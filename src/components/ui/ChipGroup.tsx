import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { radius, space, touchTarget, useTheme } from '@/theme';

import { Text } from './Text';

interface Props<T extends string> {
  label?: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}

/** Selector de una opción entre varias, en forma de "pastillas" (divisas, tipo de grupo, rol). */
export function ChipGroup<T extends string>({ label, options, value, onChange, disabled }: Props<T>) {
  return (
    <View style={styles.wrap}>
      {label ? (
        <Text variant="caption" tone="muted" style={styles.label}>
          {label}
        </Text>
      ) : null}
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Chip
              key={o.value}
              role="radio"
              label={o.label}
              selected={selected}
              disabled={disabled}
              onPress={() => onChange(o.value)}
            />
          );
        })}
      </View>
    </View>
  );
}

/** Lo mismo, pero se pueden elegir varias: cada pastilla es una casilla. */
export function ChipChecks<T extends string>({
  label,
  options,
  values,
  onChange,
  icon,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  values: readonly T[];
  onChange: (values: T[]) => void;
  /** Dibujo que acompaña al texto; el lector de pantalla no lo lee. */
  icon?: (value: T, color: string) => ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.chips} role="group" accessibilityLabel={label}>
      {options.map((o) => {
        const selected = values.includes(o.value);
        return (
          <Chip
            key={o.value}
            role="checkbox"
            label={o.label}
            icon={icon?.(o.value, selected ? colors.primary : colors.textMuted)}
            selected={selected}
            onPress={() => onChange(selected ? values.filter((v) => v !== o.value) : [...values, o.value])}
          />
        );
      })}
    </View>
  );
}

function Chip({
  role,
  label,
  selected,
  disabled,
  icon,
  onPress,
}: {
  role: 'radio' | 'checkbox';
  label: string;
  selected: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={
        role === 'radio' ? { checked: selected, selected, disabled } : { checked: selected, disabled }
      }
      aria-checked={selected}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.chip,
        {
          opacity: disabled && !selected ? 0.5 : 1,
          borderColor: selected ? colors.primary : colors.border,
          backgroundColor: selected ? colors.primarySoft : colors.surface,
        },
      ]}>
      {icon}
      <Text variant="bodyStrong" tone={selected ? 'primary' : 'default'}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  label: { marginLeft: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: touchTarget,
    minWidth: 64,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
