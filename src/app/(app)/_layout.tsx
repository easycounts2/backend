import { Stack } from 'expo-router';
import { useEffect, useRef } from 'react';
import { type HostInstance, Platform, StyleSheet, View } from 'react-native';

import { Spinner } from '@/components/ui';
import { LockScreen } from '@/components/LockScreen';
import { Entrance } from '@/features/entrance/Entrance';
import { EntranceProvider, useEntrance } from '@/features/entrance/EntranceProvider';
import { t } from '@/i18n';
import { analytics } from '@/lib/analytics';
import { useAppLock } from '@/lib/appLock';
import { useAuth } from '@/lib/auth';
import { needsConsent } from '@/lib/legal';
import { ProfileProvider, useProfile } from '@/lib/profile';
import { film, fonts, useTheme } from '@/theme';

function AppNavigator() {
  const { passwordRecovery } = useAuth();
  const { profile, loading } = useProfile();
  const { ready } = useAppLock();
  const { colors, scheme } = useTheme();
  const { state: entrance } = useEntrance();

  // Retención: como mucho un «abrió la app» por día y solo con permiso de métricas.
  useEffect(() => {
    analytics
      .opened({ theme: scheme })
      .then(() => analytics.flush())
      .catch(() => undefined);
  }, [scheme]);

  const booting = (loading && !profile) || !ready;
  const mustConsent = !passwordRecovery && needsConsent(profile);
  const free = !passwordRecovery && !mustConsent;

  // La entrada va por encima de todo, también de la carga: así no se espera a nada tras crear la cuenta.
  // Quien aún tiene que aceptar los textos legales (Apple, Google) los ve antes.
  const showEntrance = !passwordRecovery && !(profile && mustConsent) && entrance !== 'idle';
  const below = useRef<HostInstance>(null);
  useEffect(() => {
    // Lo de debajo no se puede tocar, ni enfocar con el teclado, ni leer con el lector de pantalla.
    if (Platform.OS === 'web') (below.current as unknown as HTMLElement | null)?.toggleAttribute('inert', showEntrance);
  }, [showEntrance]);

  return (
    <View style={{ flex: 1 }}>
      <View
        ref={below}
        style={{ flex: 1 }}
        accessibilityElementsHidden={showEntrance}
        importantForAccessibility={showEntrance ? 'no-hide-descendants' : 'auto'}>
        {booting ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
            <Spinner color={colors.primary} accessibilityLabel={t.common.loading} />
          </View>
        ) : (
          <Stack
            screenOptions={{
              headerShown: false,
              headerTitle: '',
              headerBackTitle: t.common.back,
              headerShadowVisible: false,
              headerTintColor: colors.primary,
              headerStyle: { backgroundColor: colors.background },
              headerTitleStyle: { fontFamily: fonts.semibold },
              contentStyle: { backgroundColor: colors.background },
            }}>
            {/* Tras un enlace de recuperar contraseña: primero, la contraseña nueva */}
            <Stack.Protected guard={passwordRecovery}>
              <Stack.Screen name="nueva-contrasena" />
            </Stack.Protected>
            {/* Apple / Google o textos legales nuevos: aceptar antes de seguir */}
            <Stack.Protected guard={mustConsent}>
              <Stack.Screen name="consentimientos" />
            </Stack.Protected>
            <Stack.Protected guard={free}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="perfil/editar" options={{ headerShown: true, title: t.profile.edit }} />
              <Stack.Screen name="perfil/borrar-cuenta" options={{ headerShown: true }} />
              <Stack.Screen name="perfil/contrasena" options={{ headerShown: true }} />
              <Stack.Screen name="perfil/crear-cuenta" options={{ headerShown: true }} />
              {/* Llega por debajo de la entrada: sin animación propia, para que el círculo aterrice en su sitio. */}
              <Stack.Screen name="primer-grupo" options={{ animation: 'none' }} />
              <Stack.Screen name="empezar" />
              <Stack.Screen name="grupos/nuevo" options={{ headerShown: true }} />
              <Stack.Screen name="movimientos/conectar" options={{ headerShown: true }} />
              <Stack.Screen name="movimientos/compartir" options={{ headerShown: true, presentation: 'modal' }} />
              <Stack.Screen name="movimientos/reglas" options={{ headerShown: true }} />
              <Stack.Screen name="grupos/unirse" options={{ headerShown: true }} />
              <Stack.Screen name="grupos/[id]/index" options={{ headerShown: true }} />
              <Stack.Screen name="grupos/[id]/invitar" options={{ headerShown: true, presentation: 'modal' }} />
              <Stack.Screen name="grupos/[id]/ajustes" options={{ headerShown: true }} />
              <Stack.Screen name="grupos/[id]/importar" options={{ headerShown: true }} />
              <Stack.Screen name="grupos/[id]/recurrentes" options={{ headerShown: true }} />
              <Stack.Screen name="grupos/[id]/miembro/[memberId]" options={{ headerShown: true }} />
              <Stack.Screen name="grupos/[id]/gasto/nuevo" options={{ headerShown: true, presentation: 'modal' }} />
              <Stack.Screen name="grupos/[id]/gasto/[expenseId]" options={{ headerShown: true }} />
              <Stack.Screen name="grupos/[id]/saldos" options={{ headerShown: true }} />
              <Stack.Screen name="grupos/[id]/liquidar" options={{ headerShown: true, presentation: 'modal' }} />
              <Stack.Screen name="grupos/[id]/preaprobaciones" options={{ headerShown: true }} />
              <Stack.Screen name="grupos/[id]/reglas" options={{ headerShown: true }} />
              <Stack.Screen name="grupos/[id]/presupuesto" options={{ headerShown: true }} />
              <Stack.Screen name="grupos/[id]/informe" options={{ headerShown: true }} />
              <Stack.Screen name="grupos/[id]/estadisticas" options={{ headerShown: true }} />
            </Stack.Protected>
          </Stack>
        )}
      </View>
      {showEntrance ? (
        entrance === 'checking' ? (
          <View style={{ ...StyleSheet.absoluteFill, backgroundColor: film.crema }} />
        ) : (
          <Entrance ready={!booting && free} />
        )
      ) : null}
      <LockScreen />
    </View>
  );
}

export default function AppLayout() {
  return (
    <ProfileProvider>
      <EntranceProvider>
        <AppNavigator />
      </EntranceProvider>
    </ProfileProvider>
  );
}
