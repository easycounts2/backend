import { PropsWithChildren, ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { space, useTheme } from '@/theme';

interface Props extends PropsWithChildren {
  scroll?: boolean;
  padded?: boolean;
  /** Pantallas a dos columnas en escritorio (ver `Columns`). */
  wide?: boolean;
  /** Campo de color a pantalla completa, detrás del contenido. */
  backdrop?: ReactNode;
  /** Acción principal, siempre al alcance del pulgar, por encima del contenido. */
  dock?: ReactNode;
}

/** Contenedor estándar de pantalla: fondo de marca, zonas seguras y ancho máximo en tablet/web. */
export function Screen({ children, scroll = true, padded = true, wide = false, backdrop, dock }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const inner = <View style={[styles.inner, wide && styles.wide, padded && styles.padded]}>{children}</View>;
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      {backdrop}
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
      {dock ? (
        <View
          style={[
            styles.dock,
            {
              backgroundColor: colors.background,
              borderTopColor: colors.border,
              paddingBottom: Math.max(insets.bottom, space.md),
            },
          ]}>
          <View style={styles.dockInner}>{dock}</View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1 },
  dock: { borderTopWidth: 1, paddingTop: space.md, paddingHorizontal: space.xl },
  dockInner: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  inner: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  wide: { maxWidth: 1080 },
  padded: { padding: space.xl, gap: space.lg },
});
