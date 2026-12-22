import { PropsWithChildren, ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { space, useTheme } from '@/theme';

interface Props extends PropsWithChildren {
  scroll?: boolean;
  padded?: boolean;
  /** Campo de color a pantalla completa, detrás del contenido. */
  backdrop?: ReactNode;
}

/** Contenedor estándar de pantalla: fondo de marca, zonas seguras y ancho máximo en tablet/web. */
export function Screen({ children, scroll = true, padded = true, backdrop }: Props) {
  const { colors } = useTheme();
  const inner = <View style={[styles.inner, padded && styles.padded]}>{children}</View>;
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1 },
  inner: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  padded: { padding: space.xl, gap: space.lg },
});
