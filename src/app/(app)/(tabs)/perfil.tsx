import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { GuestBanner } from '@/components/GuestBanner';
import { Avatar, Card, ChipGroup, ListRow, Notice, Screen, Text, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { useDiscreet } from '@/lib/discreet';
import { fetchMyData, myDataFileName } from '@/features/account/myData';
import { shareJson } from '@/features/expenses/share';
import { useCategorySuggest } from '@/features/expenses/useCategorySuggest';
import { useAnalyticsConsent } from '@/lib/analytics/useConsent';
import { useAppLock } from '@/lib/appLock';
import { useAuth } from '@/lib/auth';
import { env, isBackendConfigured } from '@/lib/env';
import { useProfile } from '@/lib/profile';
import { usePush } from '@/lib/push';
import { space, type ThemePreference, useTheme } from '@/theme';

export default function ProfileTab() {
  const { session, signOut } = useAuth();
  const { profile, avatarUri, setMarketing } = useProfile();
  const metrics = useAnalyticsConsent();
  const catSuggest = useCategorySuggest();
  const discreet = useDiscreet();
  const lock = useAppLock();
  const push = usePush();
  const theme = useTheme();
  const [notice, setNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const toast = useToast();
  const name = profile?.display_name ?? session?.user.email ?? t.profile.you;
  const usesPassword = session?.user.app_metadata?.provider === 'email';

  async function toggleLock(value: boolean) {
    setNotice(null);
    const result = await lock.setEnabled(value);
    if (result === 'unavailable') setNotice(t.profile.appLockUnavailable);
  }

  async function togglePush(value: boolean) {
    setNotice(null);
    const result = await push.set(value);
    if (result === 'denied') setNotice(t.profile.pushDenied);
    if (result === 'unavailable') setNotice(t.profile.pushUnavailable);
    if (result === 'error') setNotice(t.auth.errors.unknown);
  }

  async function toggleMarketing(value: boolean) {
    setNotice(null);
    try {
      await setMarketing(value);
    } catch {
      setNotice(t.auth.errors.unknown);
    }
  }

  async function downloadMyData() {
    if (!session || exporting) return;
    setExporting(true);
    setNotice(null);
    try {
      const data = await fetchMyData(session.user.id, session.user.email ?? null);
      await shareJson(myDataFileName(), JSON.stringify(data, null, 2));
      toast({ message: t.profile.myDataDone });
    } catch {
      setNotice(t.profile.myDataFailed);
    } finally {
      setExporting(false);
    }
  }

  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">
        {t.profile.title}
      </Text>

      <GuestBanner />
      <Card style={styles.header}>
        <Avatar uri={avatarUri} name={name} size={64} />
        <View style={styles.headerText}>
          <Text variant="heading">{name}</Text>
          <Text tone="muted">{session?.user.email ?? ''}</Text>
          {!isBackendConfigured ? <Text tone="muted">{t.profile.localMode}</Text> : null}
        </View>
      </Card>

      <Notice message={notice} />

      <Text variant="label" tone="muted">
        {t.profile.sections.account}
      </Text>
      <Card>
        <ListRow
          label={t.profile.edit}
          hint={profile?.default_currency}
          onPress={() => router.push('/perfil/editar')}
        />
        {usesPassword ? (
          <ListRow label={t.profile.changePassword} onPress={() => router.push('/perfil/contrasena')} />
        ) : null}
        <ListRow label={t.profile.signOut} onPress={signOut} />
      </Card>

      <Text variant="label" tone="muted">
        {t.profile.sections.appearance}
      </Text>
      <Card>
        <ChipGroup<ThemePreference>
          label={t.profile.theme}
          options={(['system', 'light', 'dark'] as const).map((v) => ({ value: v, label: t.profile.themes[v] }))}
          value={theme.preference}
          onChange={theme.setPreference}
        />
      </Card>

      <Text variant="label" tone="muted">
        {t.profile.sections.security}
      </Text>
      <Card>
        <ListRow
          label={t.profile.appLock}
          hint={t.profile.appLockHint}
          value={lock.enabled}
          onValueChange={toggleLock}
        />
        {push.supported ? (
          <ListRow label={t.profile.push} hint={t.profile.pushHint} value={push.enabled} onValueChange={togglePush} />
        ) : null}
      </Card>

      <Text variant="label" tone="muted">
        {t.profile.sections.privacy}
      </Text>
      <Card>
        {profile ? (
          <ListRow label={t.profile.marketing} value={profile.marketing_opt_in} onValueChange={toggleMarketing} />
        ) : null}
        {metrics.granted !== null ? (
          <ListRow
            label={t.profile.analytics}
            hint={t.profile.analyticsHint}
            value={metrics.granted}
            onValueChange={(v) => void metrics.set(v)}
          />
        ) : null}
        {catSuggest.enabled !== null ? (
          <ListRow
            label={t.profile.suggestCategories}
            hint={t.profile.suggestCategoriesHint}
            value={catSuggest.enabled}
            onValueChange={(v) => void catSuggest.setEnabled(v)}
          />
        ) : null}
        <ListRow
          label={t.design.discreet}
          hint={t.design.discreetHint}
          value={discreet.hidden}
          onValueChange={() => discreet.toggle()}
        />
        <ListRow label={t.profile.legalTerms} onPress={() => router.push('/legal/condiciones')} />
        <ListRow label={t.profile.legalPrivacy} onPress={() => router.push('/legal/privacidad')} />
        {profile && isBackendConfigured ? (
          <ListRow
            label={exporting ? t.common.loading : t.profile.myData}
            hint={t.profile.myDataHint}
            onPress={() => void downloadMyData()}
          />
        ) : null}
        {profile ? (
          <ListRow label={t.profile.deleteAccount} danger onPress={() => router.push('/perfil/borrar-cuenta')} />
        ) : null}
      </Card>

      <Text variant="caption" tone="muted">
        {t.profile.environment(env.EXPO_PUBLIC_APP_ENV)}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  headerText: { flex: 1, gap: 2 },
});
