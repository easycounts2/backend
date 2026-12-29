import { useState } from 'react';

import { Button, Notice, Screen, Text, TextField } from '@/components/ui';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { changeEmail } from '@/lib/authActions';
import { authErrorMessage } from '@/lib/authErrors';
import { goBackOr } from '@/lib/upFrom';
import { normalizeEmail, validateEmail } from '@/lib/validation';

/** El correo no cambia al pulsar: cambia al abrir los enlaces. Hasta entonces se sigue entrando con el de siempre. */
export default function ChangeEmailScreen() {
  const { session } = useAuth();
  const current = session?.user.email ?? '';
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = t.auth.changeEmail;

  async function submit() {
    const next = normalizeEmail(email);
    const invalid = validateEmail(email) ?? (next === normalizeEmail(current) ? c.same : null);
    if (invalid) return setError(invalid);
    setError(null);
    setBusy(true);
    try {
      await changeEmail(next);
      setSent(next);
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={c.title}>
      <Text variant="display" accessibilityRole="header">
        {sent ? c.sentTitle : c.title}
      </Text>
      {sent ? (
        <>
          <Text>{c.sent(current, sent)}</Text>
          <Text tone="muted">{c.until(current)}</Text>
          <Button label={c.back} variant="secondary" onPress={() => goBackOr('/ajustes')} />
        </>
      ) : (
        <>
          <Text tone="muted">{c.now(current)}</Text>
          <TextField
            label={c.label}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            inputMode="email"
            textContentType="emailAddress"
            onSubmitEditing={() => void submit()}
          />
          <Notice message={error} />
          <Button label={c.submit} loading={busy} onPress={() => void submit()} />
        </>
      )}
    </Screen>
  );
}
