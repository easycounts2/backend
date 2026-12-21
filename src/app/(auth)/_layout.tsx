import { Stack } from 'expo-router';

import { t } from '@/i18n';
import { fonts, useTheme } from '@/theme';

export const unstable_settings = { initialRouteName: 'bienvenida' };

export default function AuthLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerTitle: '',
        headerBackTitle: t.common.back,
        headerShadowVisible: false,
        headerTintColor: colors.primary,
        headerStyle: { backgroundColor: colors.background },
        headerBackTitleStyle: { fontFamily: fonts.medium },
        contentStyle: { backgroundColor: colors.background },
      }}>
      <Stack.Screen name="bienvenida" options={{ headerShown: false }} />
      <Stack.Screen name="demo" options={{ headerShown: false }} />
    </Stack>
  );
}
