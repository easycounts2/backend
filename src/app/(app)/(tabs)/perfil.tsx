import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { GuestBanner } from '@/components/GuestBanner';
import { SettingsButton } from '@/components/SettingsButton';
import { BarFace, LivingMark, useMarkSize } from '@/components/brand';
import { ListRow, Rule, Screen, Text } from '@/components/ui';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useDiscreet } from '@/lib/discreet';
import { isBackendConfigured } from '@/lib/env';
import { useProfile } from '@/lib/profile';
import { space } from '@/theme';

/** Pestaña «Yo»: quién eres, tu dinero y el modo discreto. Lo que se configura está en Ajustes, tras el engranaje. */
export default function MeTab() {
  const { session } = useAuth();
  const { profile } = useProfile();
  const discreet = useDiscreet();
  const size = Math.min(useMarkSize(480), 300);
  const name = profile?.display_name ?? session?.user.email ?? t.profile.you;

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text variant="display" accessibilityRole="header" numberOfLines={2}>
            {name}
          </Text>
          <Text tone="muted">{session?.user.email ?? ''}</Text>
          {!isBackendConfigured ? <Text tone="muted">{t.profile.localMode}</Text> : null}
        </View>
        <SettingsButton />
      </View>

      <GuestBanner />

      <View>
        <Rule />
        <ListRow label={t.home.money.title} hint={t.home.money.private} onPress={() => router.push('/dinero')} />
        <Rule />
      </View>

      {/* La privacidad no es un interruptor perdido en una lista: es media pantalla que desaparece. */}
      <View style={styles.circle}>
        <LivingMark
          size={size}
          open={0.3}
          veiled={discreet.hidden}
          unveil={{ label: t.design.discreetOn, onPress: discreet.toggle }}
          top={{
            label: discreet.hidden ? t.design.veiled : t.design.visible,
            children: (
              <BarFace label={t.design.amounts} word={discreet.hidden ? t.design.veiledWord : t.design.visibleWord} />
            ),
          }}
          bottom={{
            label: t.design.discreetOff,
            onPress: discreet.toggle,
            children: <BarFace label={t.design.discreet} word={t.design.discreetOff} />,
          }}
        />
        <Text variant="caption" tone="muted" style={styles.center}>
          {t.design.discreetHint}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  headerText: { flex: 1, gap: 2 },
  circle: { alignItems: 'center', gap: space.lg },
  center: { textAlign: 'center' },
});
