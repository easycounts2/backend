import { router } from 'expo-router';
import { useState } from 'react';

import { Button, Card, Notice, Screen, Text } from '@/components/ui';
import { t } from '@/i18n';
import { analytics } from '@/lib/analytics';
import { useProfile } from '@/lib/profile';

/**
 * Borrar la cuenta desde la app (obligatorio en App Store y Google Play). Tres toques desde la app:
 * Perfil → «Borrar mi cuenta» → «Borrar mi cuenta para siempre». Esta pantalla es la confirmación:
 * explica qué se borra y qué se queda, sin pedir que se escriba nada.
 */
export default function DeleteAccount() {
  const { deleteAccount } = useProfile();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      // El aviso de baja sale antes de borrar (sin datos personales); después se borra todo lo local de métricas.
      await analytics.track('account_deleted', { reason: 'none' }).catch(() => null);
      await analytics.flush().catch(() => 0);
      await deleteAccount();
      await analytics.setConsent(false).catch(() => undefined);
    } catch {
      setError(t.auth.errors.unknown);
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">
        {t.deleteAccount.title}
      </Text>
      <Card>
        <Text>{t.deleteAccount.body}</Text>
      </Card>
      <Notice message={error} />
      <Button label={t.deleteAccount.submit} variant="danger" loading={busy} onPress={submit} />
      <Button label={t.deleteAccount.cancel} variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
