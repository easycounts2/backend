import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { monthGrid } from '@/features/home/month';
import { MonthNav } from '@/features/home/parts';
import { t } from '@/i18n';
import { fonts, radius, space, useTheme } from '@/theme';

export type Mark = 'mine' | 'theirs' | 'both' | 'review';

/** El mes en una cuadrícula, con los días marcados. Lo usan el calendario de un grupo y el de todos. */
export function Month({
  month,
  today,
  marks,
  label,
  onPrev,
  onNext,
  legend,
}: {
  month: string;
  today: string;
  marks: ReadonlyMap<string, Mark>;
  label: string;
  onPrev: () => void;
  onNext?: () => void;
  legend: readonly (readonly [Mark, string])[];
}) {
  const { colors } = useTheme();
  const look = (m: Mark | undefined) =>
    m === 'mine'
      ? { backgroundColor: colors.bar, borderColor: colors.bar }
      : m === 'theirs'
        ? { backgroundColor: colors.barSoft, borderColor: colors.barSoft }
        : m === 'both'
          ? { backgroundColor: colors.bar, borderColor: colors.barSoft }
          : { borderColor: m ? colors.ring : 'transparent' };
  const ink = (m: Mark | undefined) =>
    m === 'mine' || m === 'both' ? colors.onBar : m === 'theirs' ? colors.onBarSoft : colors.text;
  return (
    <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <MonthNav label={label} onPrev={onPrev} onNext={onNext} />
      {/* La lista de al lado dice lo mismo con palabras: el lector de pantalla no recorre 31 casillas. */}
      <View aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <View style={styles.week}>
          {t.home.weekdayLetters.map((d, i) => (
            <View key={i} style={styles.cell}>
              <Text variant="caption" tone="muted" maxFontSizeMultiplier={1.2}>
                {d}
              </Text>
            </View>
          ))}
        </View>
        {monthGrid(month).map((week, i) => (
          <View key={i} style={styles.week}>
            {week.map((day, j) => {
              const m = day ? marks.get(day) : undefined;
              return (
                <View key={j} style={styles.cell}>
                  {day ? (
                    <View style={[styles.day, look(m)]}>
                      <Text
                        maxFontSizeMultiplier={1.2}
                        style={[
                          styles.number,
                          { color: ink(m), fontFamily: m || day === today ? fonts.semibold : fonts.regular },
                          day === today ? styles.today : null,
                        ]}>
                        {Number(day.slice(8))}
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        {legend.map(([m, text]) => (
          <View key={m} style={styles.key}>
            <View style={[styles.dot, look(m)]} />
            <Text variant="caption" tone="muted">
              {text}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.panel, padding: space.lg, gap: space.md },
  week: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 3 },
  day: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: 14, lineHeight: 18, fontVariant: ['tabular-nums'] },
  today: { textDecorationLine: 'underline' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: space.sm, paddingTop: space.xs },
  key: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
});
