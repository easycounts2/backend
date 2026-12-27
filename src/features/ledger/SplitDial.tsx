import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { chordHeight, CircleFace, FACE_MIN, shareFraction } from '@/components/brand';
import { fractionAt } from '@/components/brand/geometry';
import { Text } from '@/components/ui';
import { type CurrencyCode, formatCents } from '@/domain';
import { formatBasisPoints } from '@/features/expenses/draft';
import { percentText, t } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useMotionAllowed } from '@/lib/motion';
import { brand, flightSpring, livingCircle as lc, radius, space, touchTarget, useTheme } from '@/theme';

interface Props {
  size: number;
  /** Tu parte y el total, en céntimos. */
  mine: number;
  total: number;
  /** Quién pone el resto: un nombre o «Los otros 2». */
  restLabel: string;
  currency: CurrencyCode;
  /** Sin total válido no hay nada que repartir: se ve el círculo, sin asa. */
  enabled: boolean;
  /** Puntos básicos donde la línea se imanta: partes iguales, la mitad, lo acordado. */
  marks: readonly number[];
  /** Tu parte en céntimos si la línea se quedara ahí. Lo calcula src/domain, no este dibujo. */
  preview: (bp: number) => number;
  /** Por dónde va el dedo, o null si no se arrastra: la pantalla entera cuenta lo mismo que el círculo. */
  live: number | null;
  onLive: (bp: number | null) => void;
  onSplit: (bp: number) => void;
}

/** A menos de este tanto de una marca, la línea se queda en ella. */
const MAGNET = 0.02;
const [LOW, HIGH] = [100, 9900];
const clamp = (bp: number) => Math.min(HIGH, Math.max(LOW, bp));

/**
 * Repartir con el dedo: la línea que corta el círculo se arrastra y cada mitad dice su importe.
 * El corte va en el hilo de interfaz, con el área exacta; los céntimos los pone el dominio.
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
  const gap = d * (lc.closed + lc.open * 0.6);
  const fraction = shareFraction(mine, total);
  const settled = chordHeight(d, fraction);
  const cut = useSharedValue(settled);
  const start = useSharedValue(0);
  const last = useSharedValue(-1);

  // También se mueve sola cuando el reparto cambia abajo, escribiendo.
  useEffect(() => {
    cut.set(ok ? withSpring(settled, flightSpring) : settled);
  }, [settled, ok, cut]);

  const spots = marks.map((bp) => ({ bp, f: bp / 10000, h: chordHeight(d, bp / 10000) }));
  const [min, max] = [chordHeight(d, LOW / 10000), chordHeight(d, HIGH / 10000)];

  const drop = (bp: number) => {
    onLive(null);
    onSplit(bp);
    // Si el reparto queda igual que estaba, nadie más la devuelve a su sitio.
    const home = chordHeight(d, bp / 10000);
    cut.set(ok ? withSpring(home, flightSpring) : home);
  };
  const cancel = () => {
    onLive(null);
    cut.set(ok ? withSpring(settled, flightSpring) : settled);
  };

  const pan = usePanGesture({
    enabled,
    minDistance: 2,
    onActivate: () => {
      'worklet';
      start.set(cut.get());
      last.set(-1);
    },
    onUpdate: (e) => {
      'worklet';
      const raw = start.get() + e.translationY;
      const inside = Math.min(max, Math.max(min, raw));
      const f = fractionAt(d, inside);
      const spot = spots.find((s) => Math.abs(s.f - f) < MAGNET);
      cut.set(spot ? spot.h : inside + (raw - inside) * lc.rubber * 0.4);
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

  const topWindow = useAnimatedStyle(() => ({ transform: [{ translateY: cut.get() - d }] }));
  const topDisc = useAnimatedStyle(() => ({ transform: [{ translateY: d - cut.get() }] }));
  const lowWindow = useAnimatedStyle(() => ({ transform: [{ translateY: cut.get() + gap }] }));
  const lowDisc = useAnimatedStyle(() => ({ transform: [{ translateY: -cut.get() }] }));
  const strip = Math.max(touchTarget, gap);
  const grip = useAnimatedStyle(() => ({ transform: [{ translateY: cut.get() + gap / 2 - strip / 2 }] }));

  const bp = live ?? Math.round(fraction * 10000);
  const cents = live === null ? mine : preview(live);
  const h = live === null ? settled : chordHeight(d, live / 10000);
  const topFits = h >= FACE_MIN;
  const lowFits = d - h >= FACE_MIN;
  const box = { width: d, height: d };
  const disc = (backgroundColor: string) => ({ ...box, borderRadius: d / 2, backgroundColor });
  const spoken = `${c.part}: ${formatCents(cents, currency)}. ${restLabel}: ${formatCents(total - cents, currency)}`;

  const step = (by: number) => {
    if (enabled) onSplit(clamp(Math.round(bp / 100) * 100 + by));
  };
  const keys: Record<string, number> = { ArrowDown: 100, ArrowRight: 100, ArrowUp: -100, ArrowLeft: -100 };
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
      <GestureHandlerRootView style={{ width: d, height: d + gap }}>
        {/* Cada mitad es una ventana del círculo entero, que asoma por arriba sin verse: no debe recibir toques,
            o tapa los campos de encima (27/12, «Concepto» no respondía en el centro). */}
        <View
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
          aria-hidden
          importantForAccessibility="no-hide-descendants">
          <Animated.View style={[styles.window, box, topWindow]}>
            <Animated.View style={[disc(colors.symbolTop), topDisc]} />
            <View style={[styles.face, { bottom: 0 }]}>
              {topFits ? (
                <CircleFace
                  size={d}
                  height={h}
                  side="top"
                  label={c.part}
                  cents={cents}
                  currency={currency}
                  still={live !== null}
                />
              ) : null}
            </View>
          </Animated.View>
          <Animated.View style={[styles.window, box, lowWindow]}>
            <Animated.View style={[disc(brand.alba), lowDisc]} />
            <View style={[styles.face, { top: 0 }]}>
              {lowFits ? (
                <CircleFace
                  size={d}
                  height={d - h}
                  side="bottom"
                  label={restLabel}
                  cents={total - cents}
                  currency={currency}
                  still={live !== null}
                />
              ) : null}
            </View>
          </Animated.View>
        </View>
        <GestureDetector gesture={pan} touchAction="none">
          <Animated.View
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
            style={[styles.window, styles.strip, enabled && styles.grab, { width: d, height: strip }, grip]}>
            {enabled ? (
              <View
                style={[
                  styles.grip,
                  { backgroundColor: colors.symbolTop, transform: [{ scaleX: live === null ? 1 : 1.5 }] },
                ]}
              />
            ) : null}
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
      {/* Siempre una línea, y en el mismo sitio: al arrastrar no se mueve nada de lo de debajo. */}
      <Text variant="caption" tone={live === null && topFits && lowFits ? 'muted' : 'default'} style={styles.line}>
        {!enabled
          ? ' '
          : live !== null || !topFits || !lowFits
            ? c.dialNow(formatBasisPoints(bp), formatCents(cents, currency), formatCents(total - cents, currency))
            : c.dialHint}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.md },
  window: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  face: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  strip: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  grab: { cursor: 'grab' as 'pointer' },
  grip: { width: 44, height: 5, borderRadius: radius.pill },
  line: { textAlign: 'center', fontVariant: ['tabular-nums'] },
});
