import { router, Stack } from 'expo-router';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';

import { Spinner } from '@/components/ui';
import { LockScreen } from '@/components/LockScreen';
import { UpButton } from '@/components/UpButton';
import { t } from '@/i18n';
import { analytics } from '@/lib/analytics';
import { useAppLock } from '@/lib/appLock';
import { useAuth } from '@/lib/auth';
import { upFrom } from '@/lib/upFrom';
import { needsConsent } from '@/lib/legal';
import { ProfileProvider, useProfile } from '@/lib/profile';
import { fonts, useTheme } from '@/theme';

function AppNavigator() {
  const { passwordRecovery } = useAuth();
  const { profile, loading } = useProfile();
  const { ready } = useAppLock();
  const { colors, scheme } = useTheme();

  // Retención: como mucho un «abrió la app» por día y solo con permiso de métricas.
  useEffect(() => {
    analytics
      .opened({ theme: scheme })
      .then(() => analytics.flush())
      .catch(() => undefined);
  }, [scheme]);

  if ((loading && !profile) || !ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <Spinner late color={colors.primary} accessibilityLabel={t.common.loading} />
      </View>
    );
  }

  const mustConsent = !passwordRecovery && needsConsent(profile);
  const free = !passwordRecovery && !mustConsent;

  return (
    <View style={{ flex: 1 }}>
      <Stack
        screenOptions={({ navigation, route }) => ({
          // Sin historial (enlace, recarga, web instalada), la flecha sube a la pantalla de la que cuelga.
          headerLeft:
            navigation.canGoBack() && Platform.OS !== 'web'
              ? undefined
              : () => (
                  <UpButton
                    color={colors.primary}
                    onPress={() =>
                      navigation.canGoBack()
                        ? navigation.goBack()
                        : router.replace(upFrom(route.name, route.params as Record<string, unknown>) as never)
                    }
                  />
                ),
          headerShown: false,
          headerTitle: '',
          headerBackTitle: t.common.back,
          headerShadowVisible: false,
          headerTintColor: colors.primary,
          headerStyle: { backgroundColor: colors.background },
          headerTitleStyle: { fontFamily: fonts.semibold },
          contentStyle: { backgroundColor: colors.background },
        })}>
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
          {/* Fundido, no deslizamiento: la película empieza donde acaba el registro. */}
          <Stack.Screen name="primer-grupo" options={{ animation: 'fade' }} />
          <Stack.Screen name="empezar" />
          <Stack.Screen name="pelicula" options={{ animation: 'fade', gestureEnabled: false }} />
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
          <Stack.Screen name="grupos/[id]/premium" options={{ headerShown: true }} />
        </Stack.Protected>
      </Stack>
      <LockScreen />
    </View>
  );
}

export default function AppLayout() {
  return (
    <ProfileProvider>
      <AppNavigator />
    </ProfileProvider>
  );
}
