import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { monthGrid } from '@/features/home/month';
import { t } from '@/i18n';
import { space } from '@/theme';

import { DayCell } from './DayCell';
import type { DayMark } from './events';

/** El mes: cada día se toca y enseña debajo lo que tiene. */
export function MonthGrid({
  month,
  day,
  today,
  marks,
  hidden,
  onDay,
}: {
  month: string;
  /** El elegido, si aquí se elige. */
  day?: string;
  today: string;
  marks: ReadonlyMap<string, DayMark>;
  hidden: boolean;
  onDay: (day: string) => void;
}) {
  return (
    <View style={styles.grid}>
      <View style={styles.week} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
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
          {week.map((d, j) => (
            <View key={j} style={styles.cell}>
              {d ? (
                <DayCell
                  day={d}
                  mark={marks.get(d)}
                  today={d === today}
                  on={d === day}
                  hidden={hidden}
                  label={day ? undefined : t.calendar.openDay}
                  onPress={() => onDay(d)}
                />
              ) : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // Los márgenes de las casillas se salen del texto para que la L quede a ras del titular.
  grid: { gap: 2, marginHorizontal: -space.sm },
  week: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center' },
});
