import { type ComponentRef, type ReactNode, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { useMotionAllowed } from '@/lib/motion';
import { climaxSpring, living, markShape, motion, space, step, useTheme } from '@/theme';

import { BarContext } from './BarFace';
import { FlyBack, isFlyingTo, type Pose, takeOff, useLanding, visibleRect } from './flight';
import { Fill } from './Fill';
import { barLengths, barsBox } from './geometry';
import { Ring } from './Ring';

interface Half {
  /** Símbolo de la pantalla que se abre al tocarla: este viaja hasta allí (ver flight.tsx). */
  to?: string;
  children: ReactNode;
  /** Lo que oye el lector de pantalla y lo que hace al tocarla. */
  label: string;
  onPress?: () => void;
}

interface Props {
  /** Ancho que ocupa, con el sitio de la barra que se sale. */
  size: number;
  /** La barra de arriba sobre el total: los largos guardan la proporción exacta. 0,5 = «=». */
  fraction?: number;
  /** 0 = barras alineadas (al día). 1 = la de abajo, fuera del todo. */
  open: number;
  /** La de arriba, corrida hacia dentro, 0..1 (falta liquidar). */
  shift?: number;
  top: Half;
  bottom: Half;
  /** Modo discreto: la barra de abajo se guarda dentro del anillo. */
  veiled?: boolean;
  /** Sin color: lo que muestra ya no cuenta (p. ej. un gasto rechazado). */
  off?: boolean;
  /** Qué se nota al alinearse: el grupo queda al día o un gasto queda aceptado. */
  closes?: 'aldia' | 'sello';
  /** Con el velo puesto queda el contorno de la barra guardada; tocarlo la devuelve. */
  unveil?: { label: string; onPress?: () => void };
  /**
   * Si hay algo que hacer, la barra de abajo se desliza con el dedo hasta quedar a ras de la otra.
   * Al alinearlas se ABRE el paso siguiente; nunca acepta ni paga nada: eso se confirma en su pantalla.
   */
  onJoin?: () => void;
  /** Qué pasa al alinear las barras. Se lee debajo del símbolo. */
  hint?: string | null;
  /** Quién es este símbolo al viajar entre pantallas, y a cuál vuelve al salir. */
  flight?: { id: string; back?: string };
}

const shape = markShape.living;
/** La barra de abajo se sale por la derecha: el ancho cuenta con ello y nada se corta. */
const SPILL = 1 + step.apart;

/** Diámetro del anillo de un `LivingMark` de ancho `size`. */
export const ringSize = (size: number) => size / SPILL;

/**
 * El símbolo como interfaz: la barra de arriba, cómo estás; la de abajo, qué toca. Fuera de línea y
 * en claro, algo espera; a ras, las dos dicen «=». Solo transform y opacity.
 */
export function LivingMark({
  size,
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
  hint,
  flight,
}: Props) {
  const { colors } = useTheme();
  const ok = useMotionAllowed();
  const d = ringSize(size);
  const box = barsBox(d, shape);
  const lengths = barLengths(fraction);
  const lowOut = open * d * step.apart;
  const topOut = shift * d * step.shift;
  const wait = open > 0 && !off;

  const rect = useRef<ComponentRef<typeof View>>(null);
  // 1 = en reposo; 0 = a ras. Por encima de 1, estirado: opone resistencia.
  const pull = useSharedValue(ok && !isFlyingTo(flight?.id) ? living.arrive : 1);
  const veil = useSharedValue(veiled ? 1 : 0);
  const pale = useSharedValue(wait ? 1 : 0);
  const part = useSharedValue(fraction);
  const wasOpen = useRef(open);
  // Arrastrar no es tocar: sin esto, al soltar se abriría también lo que abre la barra.
  const dragged = useRef(false);
  const grab = () => {
    dragged.current = true;
  };
  const release = () => {
    setTimeout(() => {
      dragged.current = false;
    }, motion.slow);
  };

  // Aunque estén a ras, entran por la boca de la «C»: el recorrido no puede ser cero.
  const reach = Math.max(lowOut, d * 0.05);
  const lowAt = (p: number) => {
    'worklet';
    return p > 1 ? lowOut + (p - 1) * reach : p * lowOut;
  };
  const topAt = (p: number) => {
    'worklet';
    return p > 1 ? -topOut + (p - 1) * reach * 0.7 : -p * topOut;
  };

  useEffect(() => {
    const before = wasOpen.current;
    wasOpen.current = open;
    const closing = before > 0 && open === 0;
    if (!ok) pull.set(1);
    else {
      // Cierre de verdad: sale de donde estaba y se alinea con el muelle del clímax.
      if (closing) pull.set(1 + (before * d * step.apart) / reach);
      pull.set(withSpring(1, climaxSpring));
    }
    if (closing) haptic(closes);
  }, [open, d, reach, ok, pull, closes]);

  useEffect(() => {
    pale.set(ok ? withTiming(wait ? 1 : 0, { duration: motion.slow }) : wait ? 1 : 0);
  }, [wait, ok, pale]);
  useEffect(() => {
    part.set(ok ? withSpring(fraction, climaxSpring) : fraction);
  }, [fraction, ok, part]);
  useEffect(() => {
    veil.set(ok ? withTiming(veiled ? 1 : 0, { duration: motion.slow }) : veiled ? 1 : 0);
  }, [veiled, ok, veil]);

  // Dónde está dibujado ahora mismo, para que el viaje empiece y acabe justo encima.
  const pose = (): Pose | null => {
    const at = veiled || off ? null : visibleRect(rect.current);
    const p = pull.get();
    return at && { ...at, d, fraction, shape: 'living', topOut: topAt(p), lowOut: lowAt(p), soft: wait ? 1 : 0 };
  };
  const away = useLanding(flight?.id, pose);
  const ink = useSharedValue(away ? 0 : 1);
  useEffect(() => {
    // El texto aparece cuando el símbolo ya se ha posado: viaja la forma, no las palabras.
    ink.set(away ? 0 : ok ? withTiming(1, { duration: motion.base }) : 1);
  }, [away, ok, ink]);
  const leave = (half: Half) => {
    if (dragged.current) return;
    if (half.to && ok) takeOff(pose(), half.to);
    half.onPress?.();
  };

  function joined() {
    haptic('paso');
    if (bottom.to && ok) takeOff(pose(), bottom.to);
    onJoin?.();
    // Al volver, las barras están otra vez en su sitio.
    setTimeout(() => pull.set(1), motion.slow);
  }

  const travel = Math.max(lowOut, d * 0.05) * living.effort;
  const pan = usePanGesture({
    enabled: !!onJoin && !veiled,
    // Solo de lado: en vertical, la pantalla se desplaza como siempre.
    activeOffsetX: [-6, 6],
    failOffsetY: [-10, 10],
    onActivate: () => {
      'worklet';
      scheduleOnRN(grab);
    },
    onUpdate: (e) => {
      'worklet';
      const p = 1 + e.translationX / travel;
      pull.set(p < 0 ? p * living.rubber : p > 1 ? 1 + (p - 1) * living.rubber : p);
    },
    onDeactivate: () => {
      'worklet';
      scheduleOnRN(release);
      if (pull.get() < living.snap) {
        pull.set(withSpring(0, climaxSpring));
        scheduleOnRN(joined);
      } else pull.set(withSpring(1, climaxSpring));
    },
  });

  const topMove = useAnimatedStyle(() => ({ transform: [{ translateX: topAt(pull.get()) }] }));
  const lowMove = useAnimatedStyle(() => ({ transform: [{ translateX: lowAt(pull.get()) }] }));
  const topLong = useDerivedValue(() => barLengths(part.get()).top);
  const lowLong = useDerivedValue(() => barLengths(part.get()).bottom * (1 - veil.get()));
  const paleStyle = useAnimatedStyle(() => ({ opacity: pale.get() }));
  const topInk = useAnimatedStyle(() => ({ opacity: ink.get() }));
  const lowInk = useAnimatedStyle(() => ({ opacity: ink.get() * (1 - veil.get()) }));

  const pill = { width: box.width, height: box.h, borderRadius: box.h / 2 };
  const solid = off ? colors.border : colors.bar;
  const half = (side: 'top' | 'bottom', it: Half) => {
    const up = side === 'top';
    return (
      <Pressable
        accessibilityRole={it.onPress ? 'button' : it.label ? 'image' : undefined}
        accessibilityLabel={it.label || undefined}
        disabled={!it.onPress}
        onPress={it.onPress ? () => leave(it) : undefined}
        style={({ pressed }) => [{ width: box.width, height: d / 2 }, { opacity: pressed ? 0.85 : 1 }]}>
        <Fill width={box.width} h={box.h} top={up ? box.top : box.gap / 2} color={solid} long={up ? topLong : lowLong}>
          {up ? null : <Animated.View style={[pill, { backgroundColor: colors.barSoft }, paleStyle]} />}
        </Fill>
        <Animated.View style={[StyleSheet.absoluteFill, up ? topInk : lowInk]}>
          <BarContext.Provider
            value={{
              side,
              d,
              shape,
              length: lengths[side],
              out: up ? -topOut : lowOut,
              ink: off ? colors.text : !up && wait ? colors.onBarSoft : colors.onBar,
            }}>
            {it.children}
          </BarContext.Provider>
        </Animated.View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.wrap, { width: size }]}>
      <GestureHandlerRootView style={{ width: size, height: d, opacity: away ? 0 : 1 }}>
        {flight?.back && ok ? <FlyBack to={flight.back} pose={pose} /> : null}
        <View ref={rect} collapsable={false} pointerEvents="none" style={[styles.window, { width: d, height: d }]}>
          <Ring d={d} shape={shape} color={off ? colors.textMuted : colors.ring} />
        </View>
        {veiled && unveil ? (
          <Pressable
            accessibilityRole={unveil.onPress ? 'button' : undefined}
            disabled={!unveil.onPress}
            onPress={unveil.onPress}
            style={[
              styles.window,
              styles.ghost,
              pill,
              { left: box.x, top: box.bottom, borderColor: colors.textMuted },
            ]}>
            <Text variant="bodyStrong" maxFontSizeMultiplier={1.15} numberOfLines={box.h >= 40 ? 2 : 1}>
              {unveil.label}
            </Text>
          </Pressable>
        ) : null}
        <Animated.View style={[styles.half, { left: box.x, top: 0 }, topMove]}>{half('top', top)}</Animated.View>
        <GestureDetector gesture={pan} touchAction="pan-y">
          <Animated.View
            style={[styles.half, { left: box.x, top: d / 2 }, lowMove]}
            aria-hidden={veiled}
            pointerEvents={veiled ? 'none' : 'auto'}>
            {half('bottom', bottom)}
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
      {hint && !veiled ? (
        <Text variant="caption" tone="muted" style={styles.hint}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'center', gap: space.md },
  window: { position: 'absolute', overflow: 'hidden' },
  half: { position: 'absolute' },
  ghost: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  hint: { textAlign: 'center' },
});
