import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space, useTheme } from '@/theme';

import { Text } from './Text';

/** Apartado sin caja: etiqueta, línea fina y contenido. Lo que ordena es la línea, no una tarjeta. */
export function Section({ label, action, children }: { label: string; action?: ReactNode; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View>
      <View style={[styles.head, { borderBottomColor: colors.text }]}>
        <Text variant="label" accessibilityRole="header" style={styles.flex}>
          {label}
        </Text>
        {action}
      </View>
      {children}
    </View>
  );
}

/** Línea fina entre filas de un apartado. */
export function Rule() {
  const { colors } = useTheme();
  return <View style={[styles.rule, { backgroundColor: colors.border }]} />;
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingBottom: space.sm, borderBottomWidth: 1 },
  flex: { flex: 1 },
  rule: { height: 1 },
});
