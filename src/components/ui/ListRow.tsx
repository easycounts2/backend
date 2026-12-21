import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { space, touchTarget, useTheme } from '@/theme';

import { Text } from './Text';

interface Props {
  label: string;
  hint?: string;
  onPress?: () => void;
  /** Si se pasa, la fila muestra un interruptor. */
  value?: boolean;
  onValueChange?: (value: boolean) => void;
  danger?: boolean;
  disabled?: boolean;
}

/** Fila de ajustes: texto con flecha (navega) o con interruptor. */
export function ListRow({ label, hint, onPress, value, onValueChange, danger, disabled }: Props) {
  const { colors } = useTheme();
  const isSwitch = typeof value === 'boolean';
  const content = (
    <>
      <View style={styles.text}>
        <Text variant="bodyStrong" tone={danger ? 'danger' : 'default'}>
          {label}
        </Text>
        {hint ? (
          <Text variant="caption" tone="muted">
            {hint}
          </Text>
        ) : null}
      </View>
      {isSwitch ? (
        <Switch
          value={value}
          onValueChange={onValueChange}
          disabled={disabled}
          accessibilityLabel={label}
          // Apagado con contraste suficiente (3:1) también en modo oscuro.
          trackColor={{ true: colors.primary, false: colors.textMuted }}
          thumbColor={colors.thumb}
        />
      ) : onPress ? (
        <Text tone="muted" importantForAccessibility="no">
          ›
        </Text>
      ) : null}
    </>
  );
  if (isSwitch || !onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      {content}
    </Pressable>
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
  text: { flex: 1, gap: 2 },
});
