import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { radius, space, touchTarget, useTheme } from '@/theme';

import { Text } from './Text';

interface Props {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  /** Falta marcarla: el borde lo dice, y quien la usa explica por qué al lado. */
  invalid?: boolean;
  /** Lo que se ve en lugar del texto; `label` sigue siendo lo que se lee en voz alta. */
  children?: ReactNode;
  /** Enlace opcional a la derecha (p. ej. "Leer"). */
  action?: { label: string; onPress: () => void };
}

export function Checkbox({ label, checked, onChange, invalid, action, children }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        aria-checked={checked}
        accessibilityLabel={label}
        onPress={() => onChange(!checked)}
        hitSlop={8}
        style={styles.pressable}>
        <View
          style={[
            styles.box,
            {
              borderColor: checked ? colors.primary : invalid ? colors.danger : colors.textMuted,
              backgroundColor: checked ? colors.primary : colors.surface,
            },
          ]}>
          {checked ? (
            <Svg width={14} height={14} viewBox="0 0 24 24">
              <Path
                d="M5 12.5l4.5 4.5L19 7.5"
                stroke={colors.onPrimary}
                strokeWidth={3}
                fill="none"
                strokeLinecap="round"
              />
            </Svg>
          ) : null}
        </View>
        {children ?? <Text style={styles.label}>{label}</Text>}
      </Pressable>
      {action ? (
        <Pressable accessibilityRole="link" onPress={action.onPress} hitSlop={8} style={styles.action}>
          <Text variant="bodyStrong" tone="primary">
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pressable: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touchTarget },
  box: {
    width: 24,
    height: 24,
    borderRadius: radius.field / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { flex: 1 },
  action: { minHeight: touchTarget, justifyContent: 'center' },
});
