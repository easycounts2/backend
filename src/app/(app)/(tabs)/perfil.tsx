import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { GuestBanner } from '@/components/GuestBanner';
import { CircleFace, LivingCircle, useCircleSize } from '@/components/brand';
import { Avatar, ChipGroup, ListRow, Notice, Screen, Section, Text, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { type LangPreference, langPreference } from '@/i18n/preference';
import { changeLanguage } from '@/lib/language';
import { useDiscreet } from '@/lib/discreet';
import { fetchMyData } from '@/features/account/myData';
import { deliverMyData, readMyFile } from '@/features/account/myDataFiles';
import { pendingCount } from '@/features/expenses/outboxStore';
import { shareZip } from '@/features/expenses/share';
import { useCategorySuggest } from '@/features/expenses/useCategorySuggest';
import { useAnalyticsConsent } from '@/lib/analytics/useConsent';
import { useAppLock } from '@/lib/appLock';
import { useAuth } from '@/lib/auth';
import { isBackendConfigured } from '@/lib/env';
import { useProfile } from '@/lib/profile';
import { usePush } from '@/lib/push';
import { space, type ThemePreference, useTheme } from '@/theme';

export default function ProfileTab() {
  const { session, signOut, signOutEverywhere } = useAuth();
  const [askSignOut, setAskSignOut] = useState<string | null>(null);
  const { profile, avatarUri, setMarketing } = useProfile();
  const metrics = useAnalyticsConsent();
  const catSuggest = useCategorySuggest();
  const discreet = useDiscreet();
  const size = Math.min(useCircleSize(480), 300);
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

  /** Con gastos sin enviar, el primer toque avisa: al salir se borran de este dispositivo. */
  async function leave(everywhere: boolean) {
    setNotice(null);
    const n = askSignOut || !session ? 0 : await pendingCount(session.user.id);
    if (n) return setAskSignOut(t.profile.signOutPending(n));
    if (!everywhere) return signOut();
    if (!(await signOutEverywhere())) setNotice(t.auth.errors.network);
  }

  async function downloadMyData() {
    if (!session || exporting) return;
    setExporting(true);
    setNotice(null);
    try {
      const { data, files } = await fetchMyData(session.user.id, session.user.email ?? null);
      const { missing, parts } = await deliverMyData(data, files, readMyFile, shareZip);
      // Que falte algo se queda escrito en la pantalla; un aviso que se va solo no bastaría.
      if (missing) setNotice(t.profile.myDataMissing(missing));
      else toast({ message: parts > 1 ? t.profile.myDataParts(parts) : t.profile.myDataDone });
    } catch {
      setNotice(t.profile.myDataFailed);
    } finally {
      setExporting(false);
    }
  }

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
        <Avatar uri={avatarUri} name={name} size={76} />
      </View>

      <GuestBanner />

      {/* La privacidad no es un interruptor perdido en una lista: es media pantalla que desaparece. */}
      <View style={styles.circle}>
        <LivingCircle
          size={size}
          open={0.3}
          veiled={discreet.hidden}
          unveil={{ label: t.design.discreetOn, onPress: discreet.toggle }}
          top={{
            label: discreet.hidden ? t.design.veiled : t.design.visible,
            children: (
              <CircleFace
                size={size}
                height={size / 2}
                side="top"
                label={t.design.amounts}
                word={discreet.hidden ? t.design.veiledWord : t.design.visibleWord}
              />
            ),
          }}
          bottom={{
            label: t.design.discreetOff,
            onPress: discreet.toggle,
            children: (
              <CircleFace
                size={size}
                height={size / 2}
                side="bottom"
                label={t.design.discreet}
                word={t.design.discreetOff}
              />
            ),
          }}
        />
        <Text variant="caption" tone="muted" style={styles.center}>
          {t.design.discreetHint}
        </Text>
      </View>

      <Notice message={notice} />

      <Section label={t.profile.sections.account}>
        <ListRow
          label={t.profile.edit}
          hint={profile?.default_currency}
          onPress={() => router.push('/perfil/editar')}
        />
        {session?.user.email && isBackendConfigured ? (
          <ListRow
            label={t.profile.changeEmail}
            hint={session.user.email}
            onPress={() => router.push('/perfil/correo')}
          />
        ) : null}
        {usesPassword ? (
          <ListRow label={t.profile.changePassword} onPress={() => router.push('/perfil/contrasena')} />
        ) : null}
        {askSignOut ? <Notice message={askSignOut} tone="danger" /> : null}
        <ListRow label={t.profile.signOut} onPress={() => void leave(false)} />
        {isBackendConfigured ? (
          <ListRow label={t.profile.signOutAll} hint={t.profile.signOutAllHint} onPress={() => void leave(true)} />
        ) : null}
      </Section>

      <Section label={t.profile.sections.appearance}>
        <View style={styles.block}>
          <ChipGroup<ThemePreference>
            label={t.profile.theme}
            options={(['system', 'light', 'dark'] as const).map((v) => ({ value: v, label: t.profile.themes[v] }))}
            value={theme.preference}
            onChange={theme.setPreference}
          />
          <ChipGroup<LangPreference>
            label={t.profile.language}
            options={(['system', 'es', 'en'] as const).map((v) => ({ value: v, label: t.profile.languages[v] }))}
            value={langPreference()}
            onChange={(v) => void changeLanguage(v)}
          />
          <Text variant="caption" tone="muted">
            {t.profile.languageHint}
          </Text>
        </View>
      </Section>

      <Section label={t.profile.sections.security}>
        <ListRow
          label={t.profile.appLock}
          hint={t.profile.appLockHint}
          value={lock.enabled}
          onValueChange={toggleLock}
        />
        <ListRow label={t.safety.open} hint={t.safety.openHint} onPress={() => router.push('/seguridad')} />
        {push.supported ? (
          <ListRow label={t.profile.push} hint={t.profile.pushHint} value={push.enabled} onValueChange={togglePush} />
        ) : null}
      </Section>

      <Section label={t.profile.sections.privacy}>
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
      </Section>

      <Section label="easycounts">
        <ListRow label={t.help.open} hint={t.help.openHint} onPress={() => router.push('/ayuda')} />
        <ListRow label={t.film.watch} hint={t.film.watchHint} onPress={() => router.push('/pelicula')} />
      </Section>

      <Text variant="caption" tone="muted">
        {t.profile.version(Constants.expoConfig?.version ?? '')}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  headerText: { flex: 1, gap: 2 },
  circle: { alignItems: 'center', gap: space.lg },
  center: { textAlign: 'center' },
  block: { paddingVertical: space.lg, gap: space.lg },
});
