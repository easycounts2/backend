import { Tabs } from 'expo-router';
import { BottomTabBar } from 'expo-router/tabs';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TabIcon } from '@/components/TabIcon';
import { Logo } from '@/components/ui';
import { useBankTab } from '@/features/bank/live';
import { useAttention } from '@/features/ledger/attention';
import { t } from '@/i18n';
import { fonts, space, useTheme } from '@/theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const waiting = useAttention();
  const bank = useBankTab();
  // En escritorio y tablet en horizontal, la navegación pasa a un lateral: más cómodo con ratón.
  const wide = useWindowDimensions().width >= 1024;
  return (
    <Tabs
      // En escritorio, el lateral lleva el símbolo arriba, como la barra de una app de escritorio.
      tabBar={
        wide
          ? (props) => (
              <View style={[styles.side, { backgroundColor: colors.background, borderRightColor: colors.border }]}>
                <View style={styles.brand}>
                  <Logo size={30} />
                </View>
                <BottomTabBar {...props} />
              </View>
            )
          : undefined
      }
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarVariant: wide ? 'material' : 'uikit',
        tabBarLabelPosition: wide ? 'below-icon' : undefined,
        tabBarStyle: wide
          ? { backgroundColor: colors.background, borderRightWidth: 0, minWidth: 96, flex: 1 }
          : {
              backgroundColor: colors.background,
              borderTopColor: colors.border,
              // Alto propio: con el de serie, en la web móvil las etiquetas quedaban cortadas.
              height: 62 + insets.bottom,
              paddingTop: 6,
            },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 16 },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: t.tabs.groups,
          tabBarIcon: ({ color, focused }) => <TabIcon name="groups" color={String(color)} on={focused} />,
        }}
      />
      <Tabs.Screen
        name="movimientos"
        options={{
          title: t.tabs.movements,
          href: bank ? undefined : null,
          tabBarIcon: ({ color }) => <TabIcon name="movements" color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="actividad"
        options={{
          title: t.tabs.activity,
          tabBarAccessibilityLabel: waiting ? t.activity.waiting : undefined,
          tabBarIcon: ({ color }) => <TabIcon name="activity" color={String(color)} dot={waiting} />,
        }}
      />
      <Tabs.Screen
        name="perfil"
        options={{ title: t.tabs.profile, tabBarIcon: ({ color }) => <TabIcon name="profile" color={String(color)} /> }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  side: { borderRightWidth: StyleSheet.hairlineWidth, paddingTop: space.xl },
  brand: { alignItems: 'center', paddingBottom: space.lg },
});
