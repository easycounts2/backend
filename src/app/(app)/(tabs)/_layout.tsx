import { Tabs } from 'expo-router';

/** Las cuatro pestañas. El menú no está aquí: es el mismo en toda la app (`AppBar`). */
export default function TabsLayout() {
  return (
    <Tabs tabBar={() => null} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="calendario" />
      <Tabs.Screen name="actividad" />
      <Tabs.Screen name="perfil" />
    </Tabs>
  );
}
