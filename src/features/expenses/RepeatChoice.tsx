import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { SplitCircle } from '@/components/brand';
import { ChipGroup, Text } from '@/components/ui';
import { locale, t } from '@/i18n';
import { useDiscreet } from '@/lib/discreet';
import { useMotionAllowed } from '@/lib/motion';
import { curves, motion, space, useTheme } from '@/theme';

import { nextDates } from './recurring';
import { formatDateEs, isoDate } from './rules';
import type { Recurrence } from './types';

const FREQUENCIES: readonly Recurrence[] = ['monthly', 'weekly', 'yearly'];
const BIG = 44;
const SMALL = 28;
const ease = Easing.bezier(...(curves.reparto as readonly [number, number, number, number]));

interface Props {
  frequency: Recurrence;
  onChange: (frequency: Recurrence) => void;
  /** Fecha del gasto. Null mientras no sea una fecha de verdad: no se enseñan otras. */
  spentAt: string | null;
  /** Tu parte, 0..1: cada fecha lleva el mismo corte. */
  fraction: number;
  /** El gasto ya cuenta: su círculo está cerrado. */
  closed?: boolean;
  /** El grupo acepta los gastos sin preguntar. */
  autoAccept: boolean;
  /** Importe en la divisa del grupo, si se pagó en otra. */
  converted?: string | null;
  disabled?: boolean;
}

/** Cada cuánto se repite un gasto y en qué fechas concretas caerá. Lo usan el alta y la ficha del gasto. */
export function RepeatChoice(p: Props) {
  const r = t.expenses.repeat;
  const { hidden } = useDiscreet();
  const [today] = useState(() => isoDate());
  const next = p.spentAt ? nextDates(p.spentAt, p.frequency, today) : null;
  return (
    <View style={styles.wrap}>
      <ChipGroup
        label={t.expenses.recurring.frequency}
        options={FREQUENCIES.map((v) => ({ value: v, label: r.short[v] }))}
        value={p.frequency}
        onChange={p.onChange}
        disabled={p.disabled}
      />
      {p.spentAt && next ? (
        <Trail first={p.spentAt} dates={next.dates} fraction={hidden ? 0.5 : p.fraction} closed={Boolean(p.closed)} />
      ) : null}
      <Text variant="caption" tone="muted">
        {[p.autoAccept ? r.howAuto : r.how, next?.skipped ? r.skipped : null, p.converted ? r.fx(p.converted) : null]
          .filter(Boolean)
          .join(' ')}
      </Text>
    </View>
  );
}

/** El gasto y sus tres fechas siguientes: el mismo corte, más pequeño y abierto porque aún no ha llegado. */
function Trail(p: { first: string; dates: string[]; fraction: number; closed: boolean }) {
  const r = t.expenses.repeat;
  const { colors } = useTheme();
  const day = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d, 12).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  };
  return (
    <View
      style={styles.trail}
      accessible
      accessibilityRole="image"
      accessibilityLabel={r.trail(formatDateEs(p.first), p.dates.map(formatDateEs).join(', '))}>
      <View style={styles.stop}>
        <View style={styles.dot}>
          <SplitCircle size={BIG} fraction={p.fraction} apart={p.closed ? 0 : 0.5} />
        </View>
        <Text variant="caption" style={styles.date}>
          {day(p.first)}
        </Text>
        <Text variant="caption" tone="muted" style={styles.date}>
          {r.this}
        </Text>
      </View>
      {p.dates.map((iso, i) => (
        <Later key={i} index={i}>
          <View style={styles.dot}>
            <View style={[styles.link, { backgroundColor: colors.border }]} />
            <SplitCircle size={SMALL} fraction={p.fraction} apart={0.5} />
          </View>
          <Text variant="caption" style={styles.date}>
            {day(iso)}
          </Text>
          <Text variant="caption" tone="muted" style={styles.date}>
            {iso.slice(0, 4)}
          </Text>
        </Later>
      ))}
    </View>
  );
}

/** Cada fecha sale de la anterior. Con «reducir movimiento», aparece en su sitio con un fundido. */
function Later({ index, children }: { index: number; children: React.ReactNode }) {
  const ok = useMotionAllowed();
  const at = useSharedValue(0);
  useEffect(() => {
    at.set(
      ok
        ? withDelay(index * 80, withTiming(1, { duration: motion.slow, easing: ease }))
        : withTiming(1, { duration: motion.reduced }),
    );
  }, [at, index, ok]);
  const style = useAnimatedStyle(() => ({
    opacity: at.get(),
    transform: [{ translateX: ok ? (at.get() - 1) * 36 : 0 }],
  }));
  return <Animated.View style={[styles.stop, style]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  wrap: { gap: space.lg, paddingTop: space.sm, paddingBottom: space.lg },
  trail: { flexDirection: 'row' },
  stop: { flex: 1, alignItems: 'center' },
  dot: { height: BIG + 24, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  // Une esta fecha con la anterior, sin tocar los círculos.
  link: { position: 'absolute', height: 1, right: '50%', width: '100%', transform: [{ scaleX: 0.3 }] },
  date: { textAlign: 'center' },
});
