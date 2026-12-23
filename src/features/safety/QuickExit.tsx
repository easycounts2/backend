import * as Linking from 'expo-linking';
import { createContext, type PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui';
import { t } from '@/i18n';
import { secureStorage } from '@/lib/secureStorage';
import { useTopEdge } from '@/lib/topEdge';
import { space, touchTarget, useTheme } from '@/theme';

const KEY = 'easycounts.quickExit';
/** Una página que no llama la atención en ningún historial. */
const AWAY = 'https://www.google.com/';

/** Sale de la app ya. En la web sustituye la página, así que «Atrás» no vuelve a la última pantalla vista. */
export function leaveNow() {
  if (Platform.OS === 'web') {
    // Con un formulario a medias el navegador preguntaría «¿Salir?»: aquí no puede haber nada en medio.
    globalThis.addEventListener('beforeunload', (e) => e.stopImmediatePropagation(), { capture: true });
    globalThis.location.replace(AWAY);
  } else void Linking.openURL(AWAY);
}

type Exit = { enabled: boolean; setEnabled: (v: boolean) => void };
const Ctx = createContext<Exit>({ enabled: false, setEnabled: () => undefined });
export const useQuickExit = () => useContext(Ctx);

/**
 * Salida rápida: una barra fija arriba en todas las pantallas, si la persona la activa. Va en su propio
 * hueco, no flotando: no tapa importes ni botones. Se guarda solo en este dispositivo.
 */
export function QuickExitProvider({ children }: PropsWithChildren) {
  const [enabled, set] = useState(false);
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  useTopEdge('exit', enabled ? colors.primary : null);
  useEffect(() => {
    let alive = true;
    secureStorage
      .getItem(KEY)
      .then((v) => {
        if (alive && v === '1') set(true);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const setEnabled = useCallback((v: boolean) => {
    set(v);
    (v ? secureStorage.setItem(KEY, '1') : secureStorage.removeItem(KEY)).catch(() => undefined);
  }, []);
  const value = useMemo(() => ({ enabled, setEnabled }), [enabled, setEnabled]);

  return (
    <Ctx.Provider value={value}>
      <View style={styles.fill}>
        {enabled ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.safety.exit.button}
            accessibilityHint={t.safety.exit.buttonHint}
            onPress={leaveNow}
            style={({ pressed }) => [
              styles.bar,
              { paddingTop: insets.top, backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
            ]}>
            <View style={styles.label}>
              <Text variant="bodyStrong" style={{ color: colors.onPrimary }}>
                {t.safety.exit.button}
              </Text>
            </View>
          </Pressable>
        ) : null}
        {/* La barra ya ocupa la zona segura de arriba: debajo no se vuelve a sumar. */}
        <SafeAreaInsetsContext.Provider value={enabled ? { ...insets, top: 0 } : insets}>
          <View style={styles.fill}>{children}</View>
        </SafeAreaInsetsContext.Provider>
      </View>
    </Ctx.Provider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { alignItems: 'center' },
  label: { minHeight: touchTarget, justifyContent: 'center', paddingHorizontal: space.xl },
});
