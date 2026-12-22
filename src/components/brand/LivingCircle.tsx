import { type ReactNode, useEffect, useRef } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { useMotionAllowed } from '@/lib/motion';
import { brand, climaxSpring, livingCircle as lc, motion, useTheme } from '@/theme';

interface Half {
  children: ReactNode;
  /** Lo que oye el lector de pantalla y lo que hace al tocarla. */
  label: string;
  onPress?: () => void;
}

interface Props {
  size: number;
  /** 0 = las mitades se tocan (al día). 1 = abierto del todo. */
  open: number;
  /** Desalineado horizontal, 0..1 (falta liquidar). */
  shift?: number;
  top: Half;
  bottom: Half;
  /** Modo discreto: la mitad de abajo se guarda detrás de la de arriba. */
  veiled?: boolean;
  /** Con el velo puesto queda el contorno de la mitad guardada; tocarlo la devuelve. */
  unveil?: { label: string; onPress: () => void };
  /**
   * Si hay algo que hacer, la mitad de arriba se puede bajar con el dedo hasta tocar la otra. Al
   * juntarlas se ABRE el paso siguiente; nunca acepta ni paga nada: eso se confirma en su pantalla.
   */
  onJoin?: () => void;
}

/**
 * El círculo partido como interfaz: arriba, cómo estás; abajo, qué toca. Solo transform y opacity.
 */
export function LivingCircle({ size: d, open, shift = 0, top, bottom, veiled = false, unveil, onJoin }: Props) {
  const { colors } = useTheme();
  const ok = useMotionAllowed();
  const rest = d * lc.closed + open * d * lc.open;
  const side = shift * d * lc.shift;
  // 1 = en reposo; 0 = juntas. Por encima de 1, estirado: opone resistencia.
  const pull = useSharedValue(ok ? lc.arrive : 1);
  const veil = useSharedValue(veiled ? 1 : 0);
  const wasOpen = useRef(open);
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
    wasOpen.current = open;
    if (!ok) pull.set(1);
    else {
      // Cierre de verdad (el grupo queda al día): muelle del clímax. Si no, se posa.
      if (closing) pull.set(lc.arrive);
      pull.set(withSpring(1, climaxSpring));
    }
    if (closing) haptic('aldia');
  }, [open, ok, pull]);

  useEffect(() => {
    veil.set(ok ? withTiming(veiled ? 1 : 0, { duration: motion.slow }) : veiled ? 1 : 0);
  }, [veiled, ok, veil]);

  function joined() {
    haptic('paso');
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
      { translateY: d / 2 + rest - veil.get() * (d / 2 + rest) },
      { translateX: (side / 2) * pull.get() },
      { scale: 1 - veil.get() * 0.04 },
    ],
  }));

  return (
    <GestureHandlerRootView style={{ width: d, height: d + rest, alignSelf: 'center' }}>
      {veiled && unveil ? (
        <Pressable
          accessibilityRole="button"
          onPress={unveil.onPress}
          style={[
            styles.ghost,
            {
              top: d / 2 + rest,
              width: d,
              height: d / 2,
              borderColor: colors.border,
              borderBottomLeftRadius: d / 2,
              borderBottomRightRadius: d / 2,
            },
          ]}>
          <Text variant="bodyStrong">{unveil.label}</Text>
        </Pressable>
      ) : null}
      <Animated.View style={[styles.half, bottomMove]} aria-hidden={veiled} pointerEvents={veiled ? 'none' : 'auto'}>
        <Press half={bottom} color={brand.alba} size={d} flat="top" />
      </Animated.View>
      <GestureDetector gesture={pan} touchAction="pan-down">
        <Animated.View style={[styles.half, topMove]}>
          <Press
            half={{
              ...top,
              onPress: top.onPress
                ? () => {
                    if (!dragged.current) top.onPress?.();
                  }
                : undefined,
            }}
            color={colors.symbolTop}
            size={d}
            flat="bottom"
          />
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

function Press({ half, color, size, flat }: { half: Half; color: string; size: number; flat: 'top' | 'bottom' }) {
  const r = size / 2;
  const shape =
    flat === 'bottom'
      ? { borderTopLeftRadius: r, borderTopRightRadius: r, justifyContent: 'flex-end' as const }
      : { borderBottomLeftRadius: r, borderBottomRightRadius: r };
  return (
    <Pressable
      accessibilityRole={half.onPress ? 'button' : undefined}
      accessibilityLabel={half.label}
      disabled={!half.onPress}
      onPress={half.onPress}
      style={({ pressed }) => [
        styles.face,
        shape,
        { width: size, height: r, backgroundColor: color, opacity: pressed ? 0.92 : 1 },
      ]}>
      {half.children}
    </Pressable>
  );
}

/** Ancho útil dentro de una mitad a `y` puntos de la línea del corte. */
export function chordAt(size: number, y: number): number {
  const r = size / 2;
  return 2 * Math.sqrt(Math.max(0, r * r - y * y));
}

const styles = StyleSheet.create({
  half: { position: 'absolute', left: 0, top: 0 },
  ghost: { position: 'absolute', left: 0, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  face: { alignItems: 'center', overflow: 'hidden' },
});
