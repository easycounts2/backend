import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space, useTheme } from '@/theme';

import { Text } from './Text';

/** Apartado sin caja: un título y su contenido. Lo que separa es el aire; la línea fina, solo entre filas. */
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
  return (
    <View>
      {label ? (
        <View style={styles.head}>
          <Text variant="heading" accessibilityRole="header" style={styles.flex}>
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
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingTop: space.sm, paddingBottom: space.xs },
  flex: { flex: 1 },
  inset: { gap: space.md, paddingTop: space.md },
  rule: { height: 1 },
});
