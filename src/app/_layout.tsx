import {
  Onest_400Regular,
  Onest_500Medium,
  Onest_600SemiBold,
  Onest_700Bold,
  useFonts,
} from '@expo-google-fonts/onest';
import { Newsreader_500Medium_Italic } from '@expo-google-fonts/newsreader/500Medium_Italic';
import { loadAsync } from 'expo-font';
import { type ErrorBoundaryProps, Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { type PropsWithChildren, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BAR_HEIGHT, useAppBar, WithAppBar } from '@/components/AppBar';
import { useBar } from '@/components/bar';
import { Crash } from '@/components/Crash';
import { FlightLayer } from '@/components/brand';
import { ToastProvider } from '@/components/ui';
import { QuickExitProvider } from '@/features/safety/QuickExit';
import { FilmBridge } from '@/features/film';
import { lang } from '@/i18n';
import { AppLockProvider } from '@/lib/appLock';
import { DiscreetProvider } from '@/lib/discreet';
import { reportCrash } from '@/lib/errores';
import { AuthProvider, useAuth } from '@/lib/auth';
import { ThemeProvider, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync();

/** Quita lo que tapa la app al arrancar: en web, el símbolo de +html.tsx; en el móvil, la portada. */
function showApp() {
  SplashScreen.hideAsync();
  if (Platform.OS === 'web') document.getElementById('arranque')?.remove();
}

/** Un fallo al pintar cualquier pantalla. Sin esto, la persona se queda con el símbolo o en blanco. */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  const { error } = props;
  const segments = useSegments();
  useEffect(showApp, []);
  // Una vez por fallo, con la pantalla en la que pasó.
  const screen = useRef(segments);
  useEffect(() => reportCrash(error, screen.current), [error]);
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <Crash {...props} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const { session, loading, localPreview } = useAuth();
  const { scheme } = useTheme();
  const bar = useBar();
  const signedIn = Boolean(session) || localPreview;

  useEffect(() => {
    if (loading) return;
    showApp();
  }, [loading]);

  // Web: el lector de pantalla pronuncia según el idioma del documento (WCAG 3.1.1).
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.documentElement.lang = lang;
    // Para abrir sin conexión (scripts/sw.js). Solo en la web exportada: en desarrollo serviría código viejo.
    if (!__DEV__) void navigator.serviceWorker?.register('/sw.js').catch(() => undefined);
  }, []);

  if (loading) return null;

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <WithAppBar>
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
          <Stack.Screen name="legal/[doc]" options={{ headerShown: true, animation: 'slide_from_bottom' }} />
          {/* Enlace de solo lectura para mediador: sin cuenta, solo si todo el grupo lo aprobó */}
          <Stack.Screen
            name="mediador/[token]"
            // Quien llega por el enlace no tiene app a la que volver, y salir le haría perder el informe.
            options={({ navigation }) => ({ headerShown: navigation.canGoBack() })}
          />
          {/* Comprobar un informe y ayuda de seguridad: para cualquiera, con o sin cuenta */}
          <Stack.Screen name="verificar" options={{ headerShown: true }} />
          <Stack.Screen name="seguridad" options={{ headerShown: true }} />
          {/* Denunciar, y qué se guarda de quien aparece sin cuenta: también para quien no usa easycounts */}
          <Stack.Screen name="denunciar" options={{ headerShown: true }} />
          <Stack.Screen name="sin-cuenta" options={{ headerShown: true }} />
          {/* Ayuda, y cómo borrar la cuenta (Google Play pide una dirección pública) */}
          <Stack.Screen name="ayuda" options={{ headerShown: true }} />
          <Stack.Screen name="borrar-cuenta" options={{ headerShown: true }} />
        </Stack>
      </WithAppBar>
      <FlightLayer />
      <FilmBridge />
    </>
  );
}

/** Los avisos salen por encima del menú fijo y de la acción de la pantalla. */
function Toasts({ children }: PropsWithChildren) {
  return <ToastProvider lift={useAppBar() === 'bottom' ? BAR_HEIGHT : 0}>{children}</ToastProvider>;
}

export default function RootLayout() {
  const [fontsLoaded, fontsError] = useFonts({ Onest_400Regular, Onest_500Medium, Onest_600SemiBold });
  // Solo las usan la película y los titulares de la entrada: no se espera por ellas para enseñar la app.
  useEffect(() => {
    if (fontsLoaded) loadAsync({ Onest_700Bold, Newsreader_500Medium_Italic }).catch(() => undefined);
  }, [fontsLoaded]);
  // Si la letra no llega, la app se abre con la del sistema: peor letra, pero se puede usar.
  if (!fontsLoaded && !fontsError) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <AppLockProvider>
            <DiscreetProvider>
              <QuickExitProvider>
                <Toasts>
                  <RootNavigator />
                </Toasts>
              </QuickExitProvider>
            </DiscreetProvider>
          </AppLockProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
