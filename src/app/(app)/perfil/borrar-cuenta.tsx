import { router } from 'expo-router';
import { useState } from 'react';

import { Button, Card, Notice, Screen, Text, TextField } from '@/components/ui';
import { t } from '@/i18n';
import { analytics } from '@/lib/analytics';
import { useProfile } from '@/lib/profile';

/** Borrar la cuenta desde la app (obligatorio en App Store). Pide escribir BORRAR para evitar sustos. */
export default function DeleteAccount() {
  const { deleteAccount } = useProfile();
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = confirm.trim().toUpperCase() === t.deleteAccount.confirmWord;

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
      <TextField
        label={t.deleteAccount.confirmLabel}
        value={confirm}
        onChangeText={setConfirm}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      <Notice message={error} />
      <Button label={t.deleteAccount.submit} variant="danger" disabled={!ready} loading={busy} onPress={submit} />
      <Button label={t.deleteAccount.cancel} variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
