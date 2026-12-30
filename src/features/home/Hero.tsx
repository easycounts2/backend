import { useEffect } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { AnimatedFigure } from '@/features/home/parts';
import { Button, Skeleton, Text, useWide } from '@/components/ui';
import type { BalanceRow } from '@/features/expenses/types';
import { meterOf } from '@/features/ledger/standing';
import { t } from '@/i18n';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { useMotionAllowed } from '@/lib/motion';
import { curves, motion, radius, space, touchTarget, useTheme } from '@/theme';

import type { Standing } from './words';

const BAR = 12;

/**
 * El momento protagonista de un grupo: quién debe a quién, cuánto y qué se toca ahora. Las barras son las de la
 * «C»: arriba lo que has puesto, abajo lo que te toca. Al saldar miden lo mismo y vuelven a ser el «=».
 */
export function Hero({
  standing: { say, cents, hint },
  row,
  currency,
  lines,
  settle,
  invite,
  first,
  why,
}: {
  standing: Standing;
  row: BalanceRow | undefined;
  currency: string;
  /** Cuando son varias personas, cuánto es de cada una. */
  lines: readonly { who: string; cents: number }[];
  settle?: { label: string; onPress: () => void };
  invite?: () => void;
  /** Aún no hay cuentas: lo primero es invitar. */
  first?: boolean;
  /** Abre debajo de dónde sale el saldo. */
  why?: { open: boolean; onPress: () => void };
}) {
  const { colors } = useTheme();
  const { hidden } = useDiscreet();
  const show = useMoney();
  const wide = useWide();
  const screen = useWindowDimensions().width;
  const room = (wide ? 440 : Math.min(screen, 560) - 2 * space.xl) - 2 * space.xl;
  const money = (v: number) => show(v, currency);
  const s = t.home.standing;
  const meter = meterOf(row);
  const most = meter ? Math.max(meter.put, meter.due) : 0;
  const quiet = { bg: colors.hero, fg: colors.onHero, border: colors.onHeroMuted };
  const loud = { bg: colors.heroBar, fg: colors.onHeroBar };
  return (
    <View style={[styles.hero, { backgroundColor: colors.hero }]}>
      {why ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.why}
          accessibilityState={{ expanded: why.open }}
          aria-expanded={why.open}
          onPress={why.onPress}
          style={({ pressed }) => [styles.why, { opacity: pressed ? 0.6 : 1 }]}>
          <Text variant="caption" style={[styles.link, { color: colors.onHero }]}>
            {why.open ? s.whyClose : s.why}
          </Text>
        </Pressable>
      ) : null}
      {cents === null ? (
        <View style={styles.words}>
          <Text
            variant="title"
            accessibilityRole="header"
            style={[{ color: colors.onHero }, why ? styles.beside : null]}>
            {say}
          </Text>
          {hint ? <Text style={{ color: colors.onHeroMuted }}>{hint}</Text> : null}
        </View>
      ) : (
        <View
          style={styles.words}
          accessible
          accessibilityRole="header"
          accessibilityLabel={`${say} ${hidden ? t.design.hiddenAmount : money(cents)}`}>
          <Text variant="heading" style={[{ color: colors.onHero }, why ? styles.beside : null]}>
            {say}
          </Text>
          <AnimatedFigure cents={cents} currency={currency} room={room} color={colors.onHero} />
        </View>
      )}

      {lines.length > 1 ? (
        <View style={styles.lines}>
          {lines.map((l) => (
            <View key={l.who} style={styles.line} accessible accessibilityLabel={`${l.who}, ${money(l.cents)}`}>
              <Text style={[styles.flex, { color: colors.onHeroMuted }]} numberOfLines={1}>
                {l.who}
              </Text>
              <Text variant="amount" style={{ color: colors.onHero }}>
                {money(l.cents)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {meter ? (
        <View
          style={styles.meter}
          accessible
          accessibilityRole="image"
          accessibilityLabel={[s.meter(money(meter.put), money(meter.due)), row?.settled_cents ? s.settled : null]
            .filter(Boolean)
            .join('. ')}>
          {(
            [
              [s.put, meter.put, colors.heroBar],
              [s.due, meter.due, colors.balanceLow],
            ] as const
          ).map(([label, value, color]) => (
            <View key={label} style={styles.measure}>
              <View style={styles.line}>
                <Text variant="caption" style={[styles.flex, { color: colors.onHeroMuted }]}>
                  {label}
                </Text>
                <Text variant="caption" style={[styles.figures, { color: colors.onHero }]}>
                  {money(value)}
                </Text>
              </View>
              <View style={[styles.track, { backgroundColor: colors.heroTrack }]}>
                {/* Con los importes ocultos, el largo también hablaría: las dos iguales. */}
                <MeterBar
                  ratio={hidden ? 1 : value / most}
                  // En paz, las dos del mismo azul: es el «=» del logo.
                  color={cents === null && meter.put === meter.due ? colors.heroBar : color}
                />
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {settle || invite ? (
        <View style={styles.actions}>
          {settle ? <Button {...settle} tint={loud} style={styles.action} /> : null}
          {invite ? (
            <Button label={s.invite} onPress={invite} tint={first ? loud : quiet} style={styles.action} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Una barra que se desliza hasta su largo: al saldar se ve cómo se igualan. Solo mueve `transform`. */
function MeterBar({ ratio, color }: { ratio: number; color: string }) {
  const ok = useMotionAllowed();
  const long = useSharedValue(ok ? 0 : ratio);
  useEffect(() => {
    const [a, b, c, d] = curves.reparto;
    long.set(ok ? withTiming(ratio, { duration: motion.slow, easing: Easing.bezier(a, b, c, d) }) : ratio);
  }, [ok, ratio, long]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: `${(long.get() - 1) * 100}%` }] }));
  return <Animated.View style={[styles.fill, { backgroundColor: color }, slide]} />;
}

/** El mismo hueco mientras se lee: al llegar los datos, nada salta. */
export function HeroSkeleton() {
  return <Skeleton height={300} round={radius.panel} />;
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.panel, padding: space.xl, gap: space.xl },
  // Arriba a la derecha, a la altura de la frase que explica.
  why: {
    position: 'absolute',
    top: space.lg,
    right: space.sm,
    zIndex: 1,
    minWidth: touchTarget,
    minHeight: touchTarget,
    paddingHorizontal: space.lg,
    justifyContent: 'center',
  },
  link: { textDecorationLine: 'underline' },
  beside: { paddingRight: 72 },
  words: { gap: space.xs },
  lines: { gap: space.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1, minWidth: 0 },
  figures: { fontVariant: ['tabular-nums'] },
  meter: { gap: space.md },
  measure: { gap: 6 },
  track: { height: BAR, borderRadius: BAR / 2, overflow: 'hidden' },
  fill: { height: BAR, borderRadius: BAR / 2 },
  actions: { flexDirection: 'row', gap: space.md },
  action: { flex: 1, paddingHorizontal: space.md },
});
