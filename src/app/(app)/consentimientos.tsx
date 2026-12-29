import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AgeCheck } from '@/components/AgeCheck';
import { LegalLine } from '@/components/LegalLine';
import { Button, Logo, Notice, Screen, Text } from '@/components/ui';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useProfile } from '@/lib/profile';
import { space } from '@/theme';

/**
 * Condiciones y privacidad para quien entra con Apple/Google o cuando cambian los textos legales.
 * Quien aún no ha dicho que tiene 18 años o más lo marca aquí: con Apple y Google no hay otro sitio.
 * Lo opcional se activa en Ajustes, sin preguntar, y lo que ya estuviera dado se respeta.
 */
export default function Consents() {
  const { acceptConsents, profile } = useProfile();
  const { signOut } = useAuth();
  const [adult, setAdult] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const askAge = !profile?.adult_confirmed_at;

  async function submit() {
    setTried(true);
    if (askAge && !adult) return;
    setBusy(true);
    setError(null);
    try {
      await acceptConsents(profile?.marketing_opt_in ?? false, askAge);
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
      {askAge ? <AgeCheck checked={adult} onChange={setAdult} missing={tried} /> : null}
      <Notice message={error} />
      <Button label={t.consent.submit} loading={busy} onPress={submit} />
      <LegalLine action={t.consent.submit} />
      <Button label={t.consent.signOut} variant="ghost" onPress={signOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({ hero: { gap: space.md, paddingTop: space.xl } });
