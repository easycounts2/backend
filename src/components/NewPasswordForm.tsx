import { useState } from 'react';

import { PasswordField } from '@/components/PasswordField';
import { Button, Notice } from '@/components/ui';
import { t } from '@/i18n/es';
import { authErrorMessage } from '@/lib/authErrors';
import { updatePassword } from '@/lib/authActions';
import { validatePassword } from '@/lib/validation';

export function NewPasswordForm({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const invalid = validatePassword(password);
    if (invalid) return setError(invalid);
    setError(null);
    setBusy(true);
    try {
      await updatePassword(password);
      onDone();
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PasswordField
        label={t.auth.password}
        value={password}
        onChangeText={setPassword}
        autoComplete="new-password"
        textContentType="newPassword"
        hint={t.auth.passwordHint}
        onSubmitEditing={submit}
      />
      <Notice message={error} />
      <Button label={t.auth.newPassword.submit} loading={busy} onPress={submit} />
    </>
  );
}
