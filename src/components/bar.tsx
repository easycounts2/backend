import { router, type Stack } from 'expo-router';
import type { ComponentProps } from 'react';
import { Platform } from 'react-native';

import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { upFrom } from '@/lib/upFrom';
import { fonts, useTheme } from '@/theme';

import { UpButton } from './UpButton';

type Options = Extract<ComponentProps<typeof Stack>['screenOptions'], (...a: never[]) => unknown>;

/** Se abren como hoja: en iOS el sistema no les pone flecha, así que llevan siempre la nuestra. */
const SHEETS = [
  'legal/[doc]',
  'movimientos/compartir',
  'grupos/[id]/invitar',
  'grupos/[id]/gasto/nuevo',
  'grupos/[id]/liquidar',
];

/**
 * La barra de arriba, igual en toda la app: solo la flecha de volver, fija y sin línea ni fondo propio.
 * Sin historial (enlace, recarga, web instalada), la flecha sube a la pantalla de la que cuelga.
 */
export function useBar(): Options {
  const { colors } = useTheme();
  const { session, localPreview } = useAuth();
  const signedIn = Boolean(session) || localPreview;
  return ({ navigation, route }) => ({
    headerLeft:
      Platform.OS !== 'web' && navigation.canGoBack() && !SHEETS.includes(route.name)
        ? undefined
        : () => (
            <UpButton
              color={colors.primary}
              onPress={() =>
                navigation.canGoBack()
                  ? navigation.goBack()
                  : router.replace(
                      // Sin sesión, «/» es una pantalla privada y no lleva a ningún sitio.
                      (signedIn ? upFrom(route.name, route.params as Record<string, unknown>) : '/bienvenida') as never,
                    )
              }
            />
          ),
    headerTitle: '',
    headerBackTitle: t.common.back,
    headerShadowVisible: false,
    headerTintColor: colors.primary,
    headerStyle: { backgroundColor: colors.background },
    headerTitleStyle: { fontFamily: fonts.semibold },
    contentStyle: { backgroundColor: colors.background },
  });
}
