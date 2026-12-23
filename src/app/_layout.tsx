import {
  Onest_400Regular,
  Onest_500Medium,
  Onest_600SemiBold,
  Onest_700Bold,
  useFonts,
} from '@expo-google-fonts/onest';
import { loadAsync } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useBar } from '@/components/bar';
import { FlightLayer } from '@/components/brand';
import { ToastProvider } from '@/components/ui';
import { QuickExitProvider } from '@/features/safety/QuickExit';
import { FilmBridge } from '@/features/film';
import { lang } from '@/i18n';
import { AppLockProvider } from '@/lib/appLock';
import { DiscreetProvider } from '@/lib/discreet';
import { AuthProvider, useAuth } from '@/lib/auth';
import { ThemeProvider, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { session, loading, localPreview } = useAuth();
  const { scheme } = useTheme();
  const bar = useBar();
  const signedIn = Boolean(session) || localPreview;

  useEffect(() => {
    if (loading) return;
    SplashScreen.hideAsync();
    // En web, el círculo que se ve mientras llega la app (+html.tsx).
    if (Platform.OS === 'web') document.getElementById('arranque')?.remove();
  }, [loading]);

  // Web: el lector de pantalla pronuncia según el idioma del documento (WCAG 3.1.1).
  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.lang = lang;
  }, []);

  if (loading) return null;

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={(p) => ({ ...bar(p), headerShown: false })}>
        {/* Rutas públicas: bienvenida, registro, acceso */}
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        {/* Rutas privadas: solo con sesión */}
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        {/* Siempre accesibles: vuelta desde enlaces de email / Apple / Google, invitaciones y textos legales */}
        <Stack.Screen name="auth/callback" />
        {/* Enlaces de invitación: con o sin sesión */}
        <Stack.Screen name="unirse/[token]" options={{ headerShown: true }} />
        <Stack.Screen name="legal/[doc]" options={{ headerShown: true, presentation: 'modal' }} />
        {/* Enlace de solo lectura para mediador: sin cuenta, solo si todo el grupo lo aprobó */}
        <Stack.Screen
          name="mediador/[token]"
          // Quien llega por el enlace no tiene app a la que volver, y salir le haría perder el informe.
          options={({ navigation }) => ({ headerShown: navigation.canGoBack() })}
        />
        {/* Comprobar un informe y ayuda de seguridad: para cualquiera, con o sin cuenta */}
        <Stack.Screen name="verificar" options={{ headerShown: true }} />
        <Stack.Screen name="seguridad" options={{ headerShown: true }} />
      </Stack>
      <FlightLayer />
      <FilmBridge />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Onest_400Regular, Onest_500Medium, Onest_600SemiBold });
  // Solo la usa el saludo de la película: no se espera por ella para enseñar la app.
  useEffect(() => {
    if (fontsLoaded) loadAsync({ Onest_700Bold }).catch(() => undefined);
  }, [fontsLoaded]);
  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <AppLockProvider>
            <DiscreetProvider>
              <QuickExitProvider>
                <ToastProvider>
                  <RootNavigator />
                </ToastProvider>
              </QuickExitProvider>
            </DiscreetProvider>
          </AppLockProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
