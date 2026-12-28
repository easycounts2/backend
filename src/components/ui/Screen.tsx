import { Stack } from 'expo-router';
import { PropsWithChildren, ReactNode, useEffect, useState } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, Platform, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMotionAllowed } from '@/lib/motion';
import { motion, space, useTheme } from '@/theme';

import { Text } from './Text';

interface Props extends PropsWithChildren {
  scroll?: boolean;
  padded?: boolean;
  /** Pantallas a dos columnas en escritorio (ver `Columns`). */
  wide?: boolean;
  /** Campo de color a pantalla completa, detrás del contenido. */
  backdrop?: ReactNode;
  /** Acción principal, siempre al alcance del pulgar, por encima del contenido. */
  dock?: ReactNode;
  /** Titular que se lleva a la barra cuando el grande sale de la vista. Solo en pantallas con barra. */
  title?: string;
  /** La pantalla no repite el titular dentro: vive siempre en la barra. */
  pinned?: boolean;
  /** Dentro de las pestañas: la barra de abajo ya deja sitio al borde del móvil. */
  tabbed?: boolean;
}

/** A esta distancia el titular grande ya no se lee entero. */
const PAST = 44;

/** Contenedor estándar de pantalla: fondo de marca, zonas seguras y ancho máximo en tablet/web. */
export function Screen({
  children,
  scroll = true,
  padded = true,
  wide = false,
  backdrop,
  dock,
  title,
  pinned = false,
  tabbed = false,
}: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [past, setPast] = useState(false);
  const appear = useAppear();
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPast(e.nativeEvent.contentOffset.y > PAST);
  const inner = (
    <View style={[styles.inner, wide && styles.wide, padded && styles.padded, title ? styles.under : null]}>
      {children}
    </View>
  );
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      {title ? <BarTitle title={title} shown={pinned || past} pinned={pinned} /> : null}
      {backdrop}
      {scroll ? (
        <Animated.ScrollView
          style={appear}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          onScroll={title ? onScroll : undefined}
          scrollEventThrottle={32}>
          {inner}
        </Animated.ScrollView>
      ) : (
        <Animated.View style={[styles.fill, appear]}>{inner}</Animated.View>
      )}
      {dock ? (
        <View
          style={[
            styles.dock,
            {
              backgroundColor: colors.background,
              borderTopColor: colors.border,
              paddingBottom: tabbed ? space.md : Math.max(insets.bottom, space.md),
            },
          ]}>
          <View style={styles.dockInner}>{dock}</View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

/** En web no hay animación de pila: el contenido nuevo aparece con un fundido corto, sin corte seco. */
function useAppear() {
  const o = useSharedValue(Platform.OS === 'web' ? 0 : 1);
  useEffect(() => {
    o.set(withTiming(1, { duration: motion.base }));
  }, [o]);
  return useAnimatedStyle(() => ({ opacity: o.get() }));
}

/** El titular no desaparece al bajar: pasa a la barra, y vuelve a su sitio al subir. */
function BarTitle({ title, shown, pinned }: { title: string; shown: boolean; pinned: boolean }) {
  return <Stack.Screen options={{ headerTitle: () => <Fading title={title} shown={shown} pinned={pinned} /> }} />;
}

function Fading({ title, shown, pinned }: { title: string; shown: boolean; pinned: boolean }) {
  const ok = useMotionAllowed();
  const p = useSharedValue(shown ? 1 : 0);
  useEffect(() => {
    p.set(withTiming(shown ? 1 : 0, { duration: motion.fast }));
  }, [shown, p]);
  const style = useAnimatedStyle(() => ({
    opacity: p.get(),
    transform: [{ translateY: ok ? (1 - p.get()) * 8 : 0 }],
  }));
  return (
    <Animated.View
      style={[styles.bar, style]}
      aria-hidden={!pinned}
      importantForAccessibility={pinned ? 'auto' : 'no-hide-descendants'}>
      <Text variant="bodyStrong" numberOfLines={1} accessibilityRole={pinned ? 'header' : undefined}>
        {title}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1 },
  bar: { maxWidth: 220 },
  // La barra ya deja aire: el titular va justo debajo.
  under: { paddingTop: space.sm },
  scroll: { flexGrow: 1 },
  dock: { borderTopWidth: 1, paddingTop: space.md, paddingHorizontal: space.xl },
  dockInner: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  inner: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  wide: { maxWidth: 1080 },
  padded: { padding: space.xl, gap: space.lg },
});
