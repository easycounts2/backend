import { type ComponentRef, type ReactNode, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { useMotionAllowed } from '@/lib/motion';
import { brand, climaxSpring, livingCircle as lc, motion, useTheme } from '@/theme';

import { FlyBack, isFlyingTo, takeOff, useLanding, visibleRect } from './flight';
import { chordHeight } from './geometry';

interface Half {
  /** Círculo de la pantalla que se abre al tocarla: este viaja hasta allí (ver flight.tsx). */
  to?: string;
  children: ReactNode;
  /** Lo que oye el lector de pantalla y lo que hace al tocarla. */
  label: string;
  onPress?: () => void;
}

interface Props {
  size: number;
  /** Parte de arriba sobre el total, con el área exacta. 0,5 = el logo. */
  fraction?: number;
  /** 0 = las mitades se tocan (al día). 1 = abierto del todo. */
  open: number;
  /** Desalineado horizontal, 0..1 (falta liquidar). */
  shift?: number;
  top: Half;
  bottom: Half;
  /** Modo discreto: la mitad de abajo se guarda detrás de la de arriba. */
  veiled?: boolean;
  /** Sin color: lo que muestra ya no cuenta (p. ej. un gasto rechazado). */
  off?: boolean;
  /** Qué se nota al cerrarse: el grupo queda al día o un gasto queda aceptado. */
  closes?: 'aldia' | 'sello';
  /** Con el velo puesto queda el contorno de la mitad guardada; tocarlo la devuelve. */
  unveil?: { label: string; onPress?: () => void };
  /**
   * Si hay algo que hacer, la mitad de arriba se puede bajar con el dedo hasta tocar la otra. Al
   * juntarlas se ABRE el paso siguiente; nunca acepta ni paga nada: eso se confirma en su pantalla.
   */
  onJoin?: () => void;
  /** Quién es este círculo al viajar entre pantallas, y a cuál vuelve al salir. */
  flight?: { id: string; back?: string };
}

/**
 * El círculo partido como interfaz: arriba, cómo estás; abajo, qué toca. Solo transform y opacity.
 */
export function LivingCircle({
  size: d,
  fraction = 0.5,
  open,
  shift = 0,
  top,
  bottom,
  veiled = false,
  off = false,
  closes = 'aldia',
  unveil,
  onJoin,
  flight,
}: Props) {
  const { colors } = useTheme();
  const ok = useMotionAllowed();
  const topColor = off ? colors.textMuted : colors.symbolTop;
  const bottomColor = off ? colors.border : brand.alba;
  const rest = d * lc.closed + open * d * lc.open;
  const cut = chordHeight(d, fraction);
  const side = shift * d * lc.shift;
  // 1 = en reposo; 0 = juntas. Por encima de 1, estirado: opone resistencia.
  const box = useRef<ComponentRef<typeof View>>(null);
  const pull = useSharedValue(ok && !isFlyingTo(flight?.id) ? lc.arrive : 1);
  const veil = useSharedValue(veiled ? 1 : 0);
  const wasOpen = useRef(open);
  const wasRest = useRef(rest);
  // Arrastrar no es tocar: sin esto, al soltar se abriría también lo que abre la mitad de arriba.
  const dragged = useRef(false);
  const grab = () => {
    dragged.current = true;
  };
  const release = () => {
    setTimeout(() => {
      dragged.current = false;
    }, motion.slow);
  };

  useEffect(() => {
    const closing = wasOpen.current > 0 && open === 0;
    const from = wasRest.current / rest;
    wasOpen.current = open;
    wasRest.current = rest;
    if (!ok) pull.set(1);
    else {
      // Cierre de verdad (el grupo queda al día): muelle del clímax. Si no, se posa.
      // Sale justo de donde estaba, sin salto.
      if (closing) pull.set(from);
      pull.set(withSpring(1, climaxSpring));
    }
    if (closing) haptic(closes);
  }, [open, rest, ok, pull, closes]);

  // Dónde está dibujado ahora mismo, para que el viaje empiece y acabe justo encima.
  const pose = () => {
    const at = veiled || off ? null : visibleRect(box.current);
    const p = pull.get();
    return at && { x: at.x, y: at.y + (1 - p) * rest, d, fraction, gap: rest * p, side: side * p };
  };
  const away = useLanding(flight?.id, pose);
  const ink = useSharedValue(away ? 0 : 1);
  useEffect(() => {
    // El texto aparece cuando el círculo ya se ha posado: viaja la forma, no las palabras.
    ink.set(away ? 0 : ok ? withTiming(1, { duration: motion.base }) : 1);
  }, [away, ok, ink]);
  const inkStyle = useAnimatedStyle(() => ({ opacity: ink.get() }));
  const leave = (half: Half) => {
    if (half.to && ok) takeOff(pose(), half.to);
    half.onPress?.();
  };

  useEffect(() => {
    veil.set(ok ? withTiming(veiled ? 1 : 0, { duration: motion.slow }) : veiled ? 1 : 0);
  }, [veiled, ok, veil]);

  function joined() {
    haptic('paso');
    if (bottom.to && ok) takeOff(pose(), bottom.to);
    onJoin?.();
    // Al volver, las mitades están otra vez en su sitio.
    setTimeout(() => pull.set(1), motion.slow);
  }

  const pan = usePanGesture({
    enabled: !!onJoin && !veiled,
    // Solo hacia abajo: hacia arriba, la pantalla se desplaza como siempre.
    activeOffsetY: 6,
    failOffsetY: -6,
    onActivate: () => {
      'worklet';
      scheduleOnRN(grab);
    },
    onUpdate: (e) => {
      'worklet';
      const p = 1 - e.translationY / (rest * lc.effort);
      pull.set(p < 0 ? p * lc.rubber : p > 1 ? 1 + (p - 1) * lc.rubber : p);
    },
    onDeactivate: () => {
      'worklet';
      scheduleOnRN(release);
      if (pull.get() < lc.snap) {
        pull.set(withSpring(0, climaxSpring));
        scheduleOnRN(joined);
      } else pull.set(withSpring(1, climaxSpring));
    },
  });

  const topMove = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - pull.get()) * rest }, { translateX: (-side / 2) * pull.get() }],
  }));
  const bottomMove = useAnimatedStyle(() => ({
    opacity: 1 - veil.get(),
    transform: [
      { translateY: cut + rest - veil.get() * (cut + rest) },
      { translateX: (side / 2) * pull.get() },
      { scale: 1 - veil.get() * 0.04 },
    ],
  }));

  return (
    <GestureHandlerRootView style={{ width: d, height: d + rest, alignSelf: 'center', opacity: away ? 0 : 1 }}>
      {flight?.back && ok ? <FlyBack to={flight.back} pose={pose} /> : null}
      <View ref={box} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill} />
      {veiled && unveil ? (
        <Pressable
          accessibilityRole={unveil.onPress ? 'button' : undefined}
          disabled={!unveil.onPress}
          onPress={unveil.onPress}
          style={[
            styles.ghost,
            {
              top: cut + rest,
              width: d,
              height: d - cut,
              borderColor: colors.border,
              borderBottomLeftRadius: d / 2,
              borderBottomRightRadius: d / 2,
            },
          ]}>
          <Text variant="bodyStrong">{unveil.label}</Text>
        </Pressable>
      ) : null}
      <Animated.View style={[styles.half, bottomMove]} aria-hidden={veiled} pointerEvents={veiled ? 'none' : 'auto'}>
        <Press
          half={{ ...bottom, onPress: bottom.onPress && (() => leave(bottom)) }}
          ink={inkStyle}
          color={bottomColor}
          size={d}
          height={d - cut}
          flat="top"
        />
      </Animated.View>
      <GestureDetector gesture={pan} touchAction="pan-down">
        <Animated.View style={[styles.half, topMove]}>
          <Press
            half={{
              ...top,
              onPress: top.onPress
                ? () => {
                    if (!dragged.current) leave(top);
                  }
                : undefined,
            }}
            ink={inkStyle}
            color={topColor}
            size={d}
            height={cut}
            flat="bottom"
          />
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

function Press({
  half,
  ink,
  color,
  size,
  height,
  flat,
}: {
  half: Half;
  ink: ReturnType<typeof useAnimatedStyle<{ opacity: number }>>;
  color: string;
  size: number;
  height: number;
  flat: 'top' | 'bottom';
}) {
  return (
    <Pressable
      accessibilityRole={half.onPress ? 'button' : half.label ? 'image' : undefined}
      accessibilityLabel={half.label}
      disabled={!half.onPress}
      onPress={half.onPress}
      style={({ pressed }) => [
        styles.face,
        { width: size, height, justifyContent: flat === 'bottom' ? 'flex-end' : 'flex-start' },
        { opacity: pressed ? 0.92 : 1 },
      ]}>
      {/* El disco entero dentro de una ventana: así el corte es exacto con cualquier reparto. */}
      <View
        style={[
          styles.disc,
          flat === 'bottom' ? { top: 0 } : { bottom: 0 },
          { width: size, height: size, borderRadius: size / 2, backgroundColor: color },
        ]}
      />
      <Animated.View style={[styles.ink, ink]}>{half.children}</Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  half: { position: 'absolute', left: 0, top: 0 },
  ghost: { position: 'absolute', left: 0, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  face: { alignItems: 'center', overflow: 'hidden' },
  disc: { position: 'absolute', left: 0 },
  ink: { alignItems: 'center' },
});
