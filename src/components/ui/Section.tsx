import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space, useTheme } from '@/theme';

import { Text } from './Text';

/** Apartado sin caja: etiqueta, línea fina y contenido. Lo que ordena es la línea, no una tarjeta. */
export function Section({
  label,
  action,
  inset = false,
  children,
}: {
  /** Sin etiqueta, solo la línea: para un bloque que se explica solo. */
  label?: string;
  action?: ReactNode;
  /** Aire bajo la línea, para contenido que no son filas. */
  inset?: boolean;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View>
      {label ? (
        <View style={[styles.head, { borderBottomColor: colors.text }]}>
          <Text variant="label" accessibilityRole="header" style={styles.flex}>
            {label}
          </Text>
          {action}
        </View>
      ) : (
        <Rule />
      )}
      {inset ? <View style={styles.inset}>{children}</View> : children}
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
  inset: { gap: space.md, paddingTop: space.lg },
  rule: { height: 1 },
});
