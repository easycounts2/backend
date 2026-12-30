import { StyleSheet, View } from 'react-native';

import { GuestBanner } from '@/components/GuestBanner';
import { SettingsButton } from '@/components/SettingsButton';
import { ListRow, Rule, Screen, Text } from '@/components/ui';
import { MoneyDoor } from '@/features/personal/MoneyDoor';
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

      <MoneyDoor />

      <View>
        <Rule />
        <ListRow
          icon={discreet.hidden ? 'privado' : 'abierto'}
          label={t.design.discreetOff}
          hint={t.design.discreetHint}
          value={discreet.hidden}
          onValueChange={discreet.toggle}
        />
        <Rule />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  headerText: { flex: 1, gap: 2 },
});
