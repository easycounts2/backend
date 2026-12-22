import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Checkbox, Logo, Notice, Screen, Text } from '@/components/ui';
import { preloadFilm } from '@/features/film/source';
import { t } from '@/i18n';
import { analytics } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { useProfile } from '@/lib/profile';
import { space } from '@/theme';

/** Consentimientos RGPD para quien entra con Apple/Google o cuando cambian los textos legales. */
export default function Consents() {
  const { acceptConsents } = useProfile();
  const { signOut } = useAuth();
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [metrics, setMetrics] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Con Apple o Google no se pasa por el formulario de registro: se precarga aquí.
  useEffect(() => preloadFilm(), []);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await acceptConsents(marketing);
      await analytics.setConsent(metrics).catch(() => undefined);
    } catch {
      setError(t.auth.errors.unknown);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.hero}>
        <Logo size={56} />
        <Text variant="display" accessibilityRole="header">
          {t.consent.title}
        </Text>
        <Text tone="muted">{t.consent.body}</Text>
      </View>
      <Checkbox
        label={t.consent.terms}
        checked={terms}
        onChange={setTerms}
        action={{ label: t.consent.read, onPress: () => router.push('/legal/condiciones') }}
      />
      <Checkbox
        label={t.consent.privacy}
        checked={privacy}
        onChange={setPrivacy}
        action={{ label: t.consent.read, onPress: () => router.push('/legal/privacidad') }}
      />
      <Checkbox label={t.consent.marketing} checked={marketing} onChange={setMarketing} />
      <Checkbox label={t.consent.analytics} checked={metrics} onChange={setMetrics} />
      <Notice message={error} />
      <Button label={t.consent.submit} disabled={!terms || !privacy} loading={busy} onPress={submit} />
      <Button label={t.consent.signOut} variant="ghost" onPress={signOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({ hero: { gap: space.md, paddingTop: space.xl } });
