import {
  Onest_400Regular,
  Onest_500Medium,
  Onest_600SemiBold,
  Onest_700Bold,
  useFonts,
} from '@expo-google-fonts/onest';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components/ui';
import { CircleTransitionProvider } from '@/components/brand';
import { lang } from '@/i18n';
import { AppLockProvider } from '@/lib/appLock';
import { DiscreetProvider } from '@/lib/discreet';
import { AuthProvider, useAuth } from '@/lib/auth';
import { ThemeProvider, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { session, loading, localPreview } = useAuth();
  const { colors, scheme } = useTheme();
  const signedIn = Boolean(session) || localPreview;

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  // Web: el lector de pantalla pronuncia según el idioma del documento (WCAG 3.1.1).
  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.lang = lang;
  }, []);

  if (loading) return null;

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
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
        <Stack.Screen name="unirse/[token]" />
        <Stack.Screen name="legal/[doc]" options={{ presentation: 'modal' }} />
        {/* Enlace de solo lectura para mediador: sin cuenta, solo si todo el grupo lo aprobó */}
        <Stack.Screen name="mediador/[token]" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Onest_400Regular, Onest_500Medium, Onest_600SemiBold, Onest_700Bold });
  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <AppLockProvider>
            <DiscreetProvider>
              <ToastProvider>
                <CircleTransitionProvider>
                  <RootNavigator />
                </CircleTransitionProvider>
              </ToastProvider>
            </DiscreetProvider>
          </AppLockProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
