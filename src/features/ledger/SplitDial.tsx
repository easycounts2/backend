import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { barLengths, barsBox, Fill, Ring, shareFraction } from '@/components/brand';
import { BarContext, BarFace } from '@/components/brand/BarFace';
import { Text } from '@/components/ui';
import { type CurrencyCode, formatCents } from '@/domain';
import { formatBasisPoints } from '@/features/expenses/draft';
import { percentText, t } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useMotionAllowed } from '@/lib/motion';
import { flightSpring, living, markShape, radius, space, touchTarget, useTheme } from '@/theme';

interface Props {
  size: number;
  /** Tu parte y el total, en céntimos. */
  mine: number;
  total: number;
  /** Quién pone el resto: un nombre o «Los otros 2». */
  restLabel: string;
  currency: CurrencyCode;
  /** Sin total válido no hay nada que repartir: se ve el símbolo, sin asa. */
  enabled: boolean;
  /** Puntos básicos donde el asa se imanta: partes iguales, la mitad, lo acordado. */
  marks: readonly number[];
  /** Tu parte en céntimos si el asa se quedara ahí. Lo calcula src/domain, no este dibujo. */
  preview: (bp: number) => number;
  /** Por dónde va el dedo, o null si no se arrastra: la pantalla entera cuenta lo mismo que el símbolo. */
  live: number | null;
  onLive: (bp: number | null) => void;
  onSplit: (bp: number) => void;
}

/** A menos de este tanto de una marca, el asa se queda en ella. */
const MAGNET = 0.02;
const [LOW, HIGH] = [100, 9900];
const clamp = (bp: number) => Math.min(HIGH, Math.max(LOW, bp));

/** Entre las barras va el carril del asa: el hueco crece para que el dedo no tape los importes. */
const shape = { ...markShape.living, bar: 0.19, gap: 0.15 };
const KNOB = 28;

/**
 * Repartir con el dedo: un asa entre las dos barras. Al moverla, una crece y la otra mengua, y
 * cada una dice su importe; en el centro quedan iguales, «=». Los largos van en el hilo de
 * interfaz, con la proporción exacta; los céntimos los pone el dominio.
 */
export function SplitDial({
  size: d,
  mine,
  total,
  restLabel,
  currency,
  enabled,
  marks,
  preview,
  live,
  onLive,
  onSplit,
}: Props) {
  const { colors } = useTheme();
  const ok = useMotionAllowed();
  const c = t.circle;
  const box = barsBox(d, shape);
  // El asa recorre el largo de las barras: su centro va de punta a punta sin salirse.
  const track = box.width - KNOB;
  const fraction = shareFraction(mine, total);
  const at = useSharedValue(fraction);
  const start = useSharedValue(0);
  const last = useSharedValue(-1);

  // También se mueve sola cuando el reparto cambia abajo, escribiendo.
  useEffect(() => {
    at.set(ok ? withSpring(fraction, flightSpring) : fraction);
  }, [fraction, ok, at]);

  const spots = marks.map((bp) => ({ bp, f: bp / 10000 }));

  const drop = (bp: number) => {
    onLive(null);
    onSplit(bp);
    // Si el reparto queda igual que estaba, nadie más la devuelve a su sitio.
    at.set(ok ? withSpring(bp / 10000, flightSpring) : bp / 10000);
  };
  const cancel = () => {
    onLive(null);
    at.set(ok ? withSpring(fraction, flightSpring) : fraction);
  };

  const pan = usePanGesture({
    enabled,
    // De lado se reparte; en vertical, la pantalla se desplaza como siempre.
    activeOffsetX: [-4, 4],
    failOffsetY: [-12, 12],
    onActivate: () => {
      'worklet';
      start.set(at.get());
      last.set(-1);
    },
    onUpdate: (e) => {
      'worklet';
      const raw = start.get() + e.translationX / track;
      const f = Math.min(HIGH / 10000, Math.max(LOW / 10000, raw));
      const spot = spots.find((s) => Math.abs(s.f - f) < MAGNET);
      at.set(spot ? spot.f : Math.min(1, Math.max(0, f + (raw - f) * living.rubber * 0.2)));
      const bp = spot ? spot.bp : Math.min(9900, Math.max(100, Math.round(f * 100) * 100));
      if (bp === last.get()) return;
      last.set(bp);
      scheduleOnRN(onLive, bp);
      if (spot) scheduleOnRN(haptic, 'paso');
    },
    onDeactivate: (e) => {
      'worklet';
      if (e.canceled || last.get() < 0) scheduleOnRN(cancel);
      else scheduleOnRN(drop, last.get());
    },
  });

  const topLong = useDerivedValue(() => barLengths(at.get()).top);
  const lowLong = useDerivedValue(() => barLengths(at.get()).bottom);
  const strip = Math.max(touchTarget, box.gap);
  const grip = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() * track }] }));

  const bp = live ?? Math.round(fraction * 10000);
  const cents = live === null ? mine : preview(live);
  const lengths = barLengths(live === null ? fraction : live / 10000);
  const spoken = `${c.part}: ${formatCents(cents, currency)}. ${restLabel}: ${formatCents(total - cents, currency)}`;

  const step = (by: number) => {
    if (enabled) onSplit(clamp(Math.round(bp / 100) * 100 + by));
  };
  const keys: Record<string, number> = { ArrowUp: 100, ArrowRight: 100, ArrowDown: -100, ArrowLeft: -100 };
  const keyboard = {
    tabIndex: enabled ? 0 : -1,
    onKeyDown: (e: { key: string; preventDefault: () => void }) => {
      if (!keys[e.key]) return;
      e.preventDefault();
      step(keys[e.key]);
    },
  } as object;

  return (
    <View style={styles.wrap}>
      <GestureHandlerRootView style={{ width: d, height: d }}>
        <View
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
          aria-hidden
          importantForAccessibility="no-hide-descendants">
          <Ring d={d} shape={shape} color={colors.ring} />
          {(['top', 'bottom'] as const).map((side) => {
            const up = side === 'top';
            return (
              <View
                key={side}
                style={[styles.half, { left: box.x, top: up ? 0 : d / 2, width: box.width, height: d / 2 }]}>
                <Fill
                  width={box.width}
                  h={box.h}
                  top={up ? box.top : box.gap / 2}
                  color={up ? colors.bar : colors.barSoft}
                  long={up ? topLong : lowLong}
                />
                <BarContext.Provider
                  value={{ side, d, shape, length: lengths[side], ink: up ? colors.onBar : colors.onBarSoft }}>
                  <BarFace
                    label={up ? c.part : restLabel}
                    cents={up ? cents : total - cents}
                    currency={currency}
                    still={live !== null}
                  />
                </BarContext.Provider>
              </View>
            );
          })}
        </View>
        <GestureDetector gesture={pan} touchAction="pan-y">
          <View
            accessible
            accessibilityRole={enabled ? 'adjustable' : 'image'}
            accessibilityLabel={enabled ? c.dial : spoken}
            aria-valuemin={enabled ? 1 : undefined}
            aria-valuemax={enabled ? 99 : undefined}
            aria-valuenow={enabled ? Math.round(bp / 100) : undefined}
            aria-valuetext={enabled ? `${percentText(formatBasisPoints(bp))}. ${spoken}` : undefined}
            accessibilityActions={enabled ? [{ name: 'increment' }, { name: 'decrement' }] : undefined}
            onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 100 : -100)}
            {...keyboard}
            style={[
              styles.half,
              styles.strip,
              enabled && styles.grab,
              { left: box.x, top: (d - strip) / 2, width: box.width, height: strip },
            ]}>
            {enabled ? (
              <>
                <View style={[styles.track, { backgroundColor: colors.border }]} />
                {/* Partes iguales, a la vista: ahí las barras hacen «=». */}
                <View style={[styles.middle, { backgroundColor: colors.textMuted }]} />
                <Animated.View style={[styles.knob, grip]}>
                  <View
                    style={[
                      styles.dot,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.ring,
                        transform: [{ scale: live === null ? 1 : 1.15 }],
                      },
                    ]}
                  />
                </Animated.View>
              </>
            ) : null}
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
      {/* Siempre una línea, y en el mismo sitio: al arrastrar no se mueve nada de lo de debajo. */}
      <Text variant="caption" tone={live === null ? 'muted' : 'default'} style={styles.line}>
        {!enabled
          ? ' '
          : live !== null
            ? c.dialNow(formatBasisPoints(bp), formatCents(cents, currency), formatCents(total - cents, currency))
            : c.dialHint}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.md },
  half: { position: 'absolute' },
  strip: { justifyContent: 'center', borderRadius: radius.pill },
  grab: { cursor: 'grab' as 'pointer' },
  track: { position: 'absolute', left: KNOB / 2, right: KNOB / 2, height: 4, borderRadius: 2 },
  middle: { position: 'absolute', left: '50%', width: 2, height: 12, marginLeft: -1, borderRadius: 1 },
  knob: { position: 'absolute', left: 0, width: KNOB, height: KNOB },
  dot: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, borderWidth: 4 },
  line: { textAlign: 'center', fontVariant: ['tabular-nums'] },
});
