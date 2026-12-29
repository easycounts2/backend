import { Pressable, StyleSheet, View } from 'react-native';

import { Columns, Rule, Section, Text } from '@/components/ui';
import { monthHead, whole } from '@/features/home/words';
import { monthOf } from '@/features/planning/rules';
import { t } from '@/i18n';
import { useDiscreet } from '@/lib/discreet';
import { space, useTheme } from '@/theme';

import { type Money, Track } from './parts';
import type { yearView } from './rules';

/** Mes a mes con las dos barras de la marca: arriba lo que entra, abajo lo que sale, a la misma escala. */
export function YearPanel({
  year,
  currency,
  today,
  money,
  onMonth,
}: {
  year: ReturnType<typeof yearView>;
  currency: string;
  today: string;
  money: Money;
  onMonth: (month: string) => void;
}) {
  const y = t.personal.year;
  const { colors } = useTheme();
  const { hidden } = useDiscreet();
  const show = (cents: number) => whole(money(cents, currency));
  const top = Math.max(1, ...year.months.flatMap((m) => [m.in, m.out]));
  const avg = year.average;
  const head =
    avg === null
      ? t.personal.tabs.year
      : avg > 0
        ? y.average(show(avg))
        : avg < 0
          ? y.averageOver(show(-avg))
          : y.averageEven;
  return (
    <Columns
      lead={
        <View style={styles.words}>
          <Text variant="display" accessibilityRole="header">
            {head}
          </Text>
          <Text tone="muted">
            {!year.months.length ? y.none : avg === null ? y.soon : `${y.of(year.closed)} ${y.aside}`}
          </Text>
        </View>
      }>
      {year.months.length ? (
        <Section label={y.months}>
          {[...year.months].reverse().map((m) => {
            const name = monthHead(m.month, today);
            const running = m.month === monthOf(today);
            return (
              <View key={m.month}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={y.row(name, show(m.in), show(m.out), show(m.left))}
                  onPress={() => onMonth(m.month)}
                  style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}>
                  <View style={styles.head}>
                    <Text variant="bodyStrong" style={styles.flex}>
                      {name}
                      {running ? <Text variant="caption" tone="muted">{`  ${y.running}`}</Text> : null}
                    </Text>
                    <Text variant="amount">{m.in ? show(m.left) : show(-m.out)}</Text>
                  </View>
                  <View style={styles.bars} aria-hidden importantForAccessibility="no-hide-descendants">
                    <Track ratio={m.in / top} color={colors.ring} label="" hidden={hidden} height={8} />
                    <Track ratio={m.out / top} color={colors.bar} label="" hidden={hidden} height={8} />
                  </View>
                </Pressable>
                <Rule />
              </View>
            );
          })}
        </Section>
      ) : null}
    </Columns>
  );
}

const styles = StyleSheet.create({
  words: { gap: space.sm },
  flex: { flex: 1 },
  row: { gap: space.md, paddingVertical: space.lg },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  bars: { gap: space.xs },
  pressed: { opacity: 0.6 },
});
