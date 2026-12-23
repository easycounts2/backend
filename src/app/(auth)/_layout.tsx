import { Stack } from 'expo-router';

import { useBar } from '@/components/bar';

export const unstable_settings = { initialRouteName: 'bienvenida' };

export default function AuthLayout() {
  const bar = useBar();
  return (
    <Stack screenOptions={bar}>
      <Stack.Screen name="bienvenida" options={{ headerShown: false }} />
    </Stack>
  );
}
