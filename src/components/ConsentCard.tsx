import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Checkbox, Notice, Text } from '@/components/ui';
import { t } from '@/i18n';
import { authErrorMessage } from '@/lib/authErrors';
import { analytics } from '@/lib/analytics';
import { useProfile } from '@/lib/profile';
import { space } from '@/theme';

/**
 * Los dos permisos opcionales, fuera del registro: se preguntan una vez, cuando ya hay un grupo.
 * Nada viene marcado y decir que no cuesta lo mismo que decir que sí.
 */
export function ConsentCard() {
  const { profile, setMarketing } = useProfile();
  const [ask, setAsk] = useState(false);
  const [news, setNews] = useState(false);
  const [metrics, setMetrics] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void analytics.getConsent().then((c) => alive && setAsk(c === 'unset'));
    return () => {
      alive = false;
    };
  }, []);

  async function answer(withNews: boolean, withMetrics: boolean) {
    setBusy(true);
    setError(null);
    try {
      if (withNews && !profile?.marketing_opt_in) await setMarketing(true);
      await analytics.setConsent(withMetrics);
      setAsk(false);
      if (withMetrics) void analytics.flush().catch(() => 0);
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (!ask || !profile) return null;
  const c = t.consent;
  return (
    <Card style={styles.card}>
      <Text variant="heading" accessibilityRole="header">
        {c.askTitle}
      </Text>
      <Text tone="muted">{c.askBody}</Text>
      {profile.marketing_opt_in ? null : <Checkbox label={c.marketing} checked={news} onChange={setNews} />}
      <Checkbox label={c.analytics} checked={metrics} onChange={setMetrics} />
      <Notice message={error} />
      <View style={styles.actions}>
        <Button label={c.askNone} variant="secondary" disabled={busy} onPress={() => void answer(false, false)} />
        <Button
          label={c.askSave}
          variant="secondary"
          loading={busy}
          disabled={!news && !metrics}
          onPress={() => void answer(news, metrics)}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: space.md }, actions: { gap: space.sm } });
