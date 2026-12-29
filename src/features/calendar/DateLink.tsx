import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components/ui';
import { formatDateEs } from '@/features/expenses/rules';
import { t } from '@/i18n';

import { calendarHref } from './link';

/** Una fecha que lleva a su día en el calendario, con lo que la acompaña en la misma línea. */
export function DateLink({ date, more = [] }: { date: string; more?: readonly (string | null)[] }) {
  const rest = more.filter(Boolean);
  const said = formatDateEs(date);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${[said, ...rest].join(', ')}. ${t.calendar.inCalendar}`}
      onPress={() => router.push(calendarHref(date))}
      hitSlop={{ top: 10, bottom: 10 }}
      style={({ pressed }) => [styles.line, pressed ? styles.pressed : null]}>
      <Text tone="muted">
        <Text tone="primary" style={styles.date}>
          {said}
        </Text>
        {rest.map((x) => ` · ${x}`).join('')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { alignSelf: 'flex-start' },
  date: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.6 },
});
