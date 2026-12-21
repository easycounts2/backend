import { Tabs } from 'expo-router';
import { useWindowDimensions } from 'react-native';

import { TabIcon } from '@/components/TabIcon';
import { t } from '@/i18n/es';
import { fonts, useTheme } from '@/theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  // En escritorio y tablet en horizontal, la navegación pasa a un lateral: más cómodo con ratón.
  const wide = useWindowDimensions().width >= 1024;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarVariant: wide ? 'material' : 'uikit',
        tabBarLabelPosition: wide ? 'below-icon' : undefined,
        tabBarStyle: wide
          ? { backgroundColor: colors.background, borderRightColor: colors.border, minWidth: 96 }
          : { backgroundColor: colors.background, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: t.tabs.groups, tabBarIcon: ({ color }) => <TabIcon name="groups" color={String(color)} /> }}
      />
      <Tabs.Screen
        name="movimientos"
        options={{
          title: t.tabs.movements,
          tabBarIcon: ({ color }) => <TabIcon name="movements" color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="actividad"
        options={{
          title: t.tabs.activity,
          tabBarIcon: ({ color }) => <TabIcon name="activity" color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="perfil"
        options={{ title: t.tabs.profile, tabBarIcon: ({ color }) => <TabIcon name="profile" color={String(color)} /> }}
      />
    </Tabs>
  );
}
