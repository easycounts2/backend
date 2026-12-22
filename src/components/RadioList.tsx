import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { space, touchTarget, useTheme } from '@/theme';

interface Props<T extends string> {
  label: string;
  options: readonly { value: T; label: string; hint: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** Una opción entre varias cuando el nombre no basta: cada una con su explicación entera. */
export function RadioList<T extends string>({ label, options, value, onChange }: Props<T>) {
  const { colors } = useTheme();
  return (
    <View>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              aria-checked={on}
              accessibilityLabel={`${o.label}. ${o.hint}`}
              onPress={() => onChange(o.value)}
              style={styles.row}>
              <View style={[styles.ring, { borderColor: on ? colors.primary : colors.textMuted }]}>
                {on ? <View style={[styles.dot, { backgroundColor: colors.primary }]} /> : null}
              </View>
              <View style={styles.text}>
                <Text variant="bodyStrong">{o.label}</Text>
                <Text variant="caption" tone="muted">
                  {o.hint}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: touchTarget + 8,
    paddingVertical: space.sm,
  },
  ring: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6 },
  text: { flex: 1, gap: 2 },
});
