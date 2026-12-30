import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { Spinner } from '@/components/ui';
import { LockScreen } from '@/components/LockScreen';
import { useHoldBar } from '@/components/AppBar';
import { useBar } from '@/components/bar';
import { t } from '@/i18n';
import { analytics } from '@/lib/analytics';
import { useAppLock } from '@/lib/appLock';
import { useAuth } from '@/lib/auth';
import { needsConsent } from '@/lib/legal';
import { ProfileProvider, useProfile } from '@/lib/profile';
import { useTheme } from '@/theme';

function AppNavigator() {
  const { passwordRecovery } = useAuth();
  const { profile, loading } = useProfile();
  const { ready } = useAppLock();
  const { colors, scheme } = useTheme();
  const bar = useBar();

  // Retención: como mucho un «abrió la app» por día y solo con permiso de métricas.
  useEffect(() => {
    analytics
      .opened({ theme: scheme })
      .then(() => analytics.flush())
      .catch(() => undefined);
  }, [scheme]);

  const waiting = (loading && !profile) || !ready;
  const mustConsent = !passwordRecovery && needsConsent(profile);
  const free = !passwordRecovery && !mustConsent;
  useHoldBar(waiting || !free);

  if (waiting) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <Spinner late color={colors.primary} accessibilityLabel={t.common.loading} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={(p) => ({ ...bar(p), headerShown: false })}>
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
          <Stack.Screen name="ajustes" options={{ headerShown: true }} />
          <Stack.Screen name="perfil/editar" options={{ headerShown: true, title: t.profile.edit }} />
          <Stack.Screen name="perfil/archivados" options={{ headerShown: true, title: t.groups.archived }} />
          <Stack.Screen name="perfil/borrar-cuenta" options={{ headerShown: true }} />
          <Stack.Screen name="perfil/contrasena" options={{ headerShown: true }} />
          <Stack.Screen name="perfil/correo" options={{ headerShown: true }} />
          <Stack.Screen name="perfil/crear-cuenta" options={{ headerShown: true }} />
          {/* Fundido, no deslizamiento: la película empieza donde acaba el registro. */}
          <Stack.Screen name="primer-grupo" options={{ animation: 'fade' }} />
          <Stack.Screen name="empezar" options={{ headerShown: true }} />
          <Stack.Screen name="pelicula" options={{ animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="finanzas/index" options={{ headerShown: true }} />
          <Stack.Screen name="finanzas/apunte" options={{ headerShown: true, animation: 'slide_from_bottom' }} />
          <Stack.Screen name="gasto" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/nuevo" options={{ headerShown: true }} />
          <Stack.Screen name="movimientos/index" options={{ headerShown: true }} />
          <Stack.Screen name="movimientos/conectar" options={{ headerShown: true }} />
          <Stack.Screen name="movimientos/compartir" options={{ headerShown: true, animation: 'slide_from_bottom' }} />
          <Stack.Screen name="movimientos/reglas" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/unirse" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/index" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/gastos" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/mas" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/parte/[parte]" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/exportar" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/calendario" />
          <Stack.Screen name="grupos/[id]/invitar" options={{ headerShown: true, animation: 'slide_from_bottom' }} />
          <Stack.Screen name="grupos/[id]/ajustes" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/importar" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/recurrentes" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/buscar" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/revisar" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/miembro/[memberId]" options={{ headerShown: true }} />
          <Stack.Screen
            name="grupos/[id]/gasto/nuevo"
            options={{ headerShown: true, animation: 'slide_from_bottom' }}
          />
          <Stack.Screen name="grupos/[id]/gasto/[expenseId]" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/saldos" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/liquidar" options={{ headerShown: true, animation: 'slide_from_bottom' }} />
          <Stack.Screen name="grupos/[id]/preaprobaciones" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/reglas" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/acuerdo" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/presupuesto" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/informe" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/estadisticas" options={{ headerShown: true }} />
          <Stack.Screen name="grupos/[id]/anual" options={{ headerShown: true }} />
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
