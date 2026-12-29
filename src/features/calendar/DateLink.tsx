import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components/ui';
import { formatDateEs } from '@/features/expenses/rules';
import { t } from '@/i18n';
import { space, touchTarget } from '@/theme';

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
  // Alto de dedo sin separar más la línea de lo que la rodea.
  line: { alignSelf: 'flex-start', minHeight: touchTarget, justifyContent: 'center', marginVertical: -space.sm },
  date: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.6 },
});
