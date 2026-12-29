import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { t } from '@/i18n';
import { fonts, radius, useTheme } from '@/theme';

import { Bars } from './Bars';
import type { DayMark } from './events';
import { dayFull } from './words';

/** Un día: el número y, debajo, las dos barras. Un punto si te toca algo; un aro si hay algo sin importe de gasto. */
export function DayCell({
  day,
  mark,
  today,
  on,
  hidden,
  letter,
  outside,
  label,
  onPress,
}: {
  day: string;
  mark?: DayMark;
  today: boolean;
  on: boolean;
  hidden: boolean;
  /** Inicial del día de la semana, donde no hay cabecera. */
  letter?: string;
  outside?: boolean;
  /** Cómo se dice lo que hace al tocarlo, si no es elegir el día. */
  label?: (day: string) => string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const ink = on ? colors.onPrimary : today ? colors.primary : outside ? colors.textMuted : colors.text;
  const said = [
    today ? t.home.today : null,
    label ? label(dayFull(day)) : dayFull(day),
    t.calendar.things(mark?.count ?? 0),
    mark?.todo ? t.calendar.legend.todo : null,
  ];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={said.filter(Boolean).join(', ')}
      accessibilityState={{ selected: on }}
      aria-pressed={label ? undefined : on}
      onPress={onPress}
      style={({ pressed }) => [
        styles.cell,
        on ? { backgroundColor: colors.primary } : null,
        pressed ? styles.pressed : null,
      ]}>
      {letter ? (
        <Text variant="caption" tone="muted" maxFontSizeMultiplier={1.2}>
          {letter}
        </Text>
      ) : null}
      <Text
        maxFontSizeMultiplier={1.2}
        style={[
          styles.number,
          { color: ink, fontFamily: today || on ? fonts.bold : mark ? fonts.medium : fonts.regular },
          today && !on ? styles.today : null,
        ]}>
        {Number(day.slice(8))}
      </Text>
      <View style={styles.mark}>
        {mark?.part != null ? (
          <Bars
            part={mark.part}
            coming={mark.coming}
            hidden={hidden}
            width={22}
            color={on ? colors.onPrimary : undefined}
          />
        ) : mark && !mark.todo ? (
          <View style={[styles.ring, { borderColor: on ? colors.onPrimary : colors.textMuted }]} />
        ) : null}
      </View>
      {mark?.todo ? <View style={[styles.dot, { backgroundColor: on ? colors.onPrimary : colors.accent }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cell: {
    width: '100%',
    maxWidth: 48,
    minHeight: 50,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 5,
  },
  number: { fontSize: 16, lineHeight: 20, fontVariant: ['tabular-nums'] },
  today: { textDecorationLine: 'underline' },
  mark: { height: 10, justifyContent: 'center', alignItems: 'center' },
  ring: { width: 7, height: 7, borderRadius: 4, borderWidth: 1.5 },
  dot: { position: 'absolute', top: 5, right: 3, width: 7, height: 7, borderRadius: 4 },
  pressed: { opacity: 0.6 },
});
