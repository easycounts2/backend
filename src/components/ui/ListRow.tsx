import { Pressable, StyleSheet, View } from 'react-native';

import { BrandSwitch } from './BrandSwitch';
import { BrandIcon, type BrandIconName } from '@/components/BrandIcon';
import { space, touchTarget, useTheme } from '@/theme';

import { Text } from './Text';

interface Props {
  label: string;
  hint?: string;
  /** Icono a la izquierda (kit de marca). */
  icon?: BrandIconName;
  onPress?: () => void;
  /** Si se pasa, la fila muestra un interruptor. */
  value?: boolean;
  onValueChange?: (value: boolean) => void;
  /** Fila que se abre y se cierra: lo que hay dentro va en `hint`. */
  expanded?: boolean;
  danger?: boolean;
  disabled?: boolean;
}

/** Fila de ajustes: texto con flecha (navega) o con interruptor. */
export function ListRow({ label, hint, icon, onPress, value, onValueChange, expanded, danger, disabled }: Props) {
  const isSwitch = typeof value === 'boolean';
  const { colors } = useTheme();
  const content = (
    <>
      {icon ? <BrandIcon name={icon} color={danger ? colors.danger : colors.primary} /> : null}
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
        <BrandSwitch value={value} onValueChange={onValueChange} disabled={disabled} label={label} />
      ) : onPress ? (
        <Text tone="muted" importantForAccessibility="no">
          {expanded === undefined ? '›' : expanded ? '−' : '+'}
        </Text>
      ) : null}
    </>
  );
  if (isSwitch || !onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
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
