import { Stack } from 'expo-router';
import { useState } from 'react';

import { PasswordField } from '@/components/PasswordField';
import { Button, Notice, Screen, Text, TextField } from '@/components/ui';
import { t } from '@/i18n';
import { authErrorMessage } from '@/lib/authErrors';
import { upgradeGuest } from '@/lib/guest';
import { validateEmail, validateName, validatePassword } from '@/lib/validation';

/** Invitado → cuenta con email. Conserva el mismo usuario, sus grupos y sus decisiones. */
export default function CreateAccount() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const errors = { name: validateName(name), email: validateEmail(email), password: validatePassword(password) };
  const valid = !errors.name && !errors.email && !errors.password;

  async function submit() {
    setTouched(true);
    setError(null);
    if (!valid) return;
    setBusy(true);
    try {
      await upgradeGuest({ name, email, password });
      setSent(email.trim());
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={t.guest.title}>
      <Stack.Screen options={{ title: t.guest.title }} />
      <Text variant="display" accessibilityRole="header">
        {t.guest.title}
      </Text>
      <Text tone="muted">{t.guest.body}</Text>
      {sent ? (
        <Notice tone="info" message={t.guest.sent(sent)} />
      ) : (
        <>
          <TextField
            label={t.auth.name}
            hint={t.auth.nameHint}
            value={name}
            onChangeText={setName}
            autoComplete="name"
            error={touched ? errors.name : null}
          />
          <TextField
            label={t.auth.email}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            error={touched ? errors.email : null}
          />
          <PasswordField
            label={t.auth.password}
            value={password}
            onChangeText={setPassword}
            autoComplete="new-password"
            textContentType="newPassword"
            hint={t.auth.passwordHint}
            error={touched ? errors.password : null}
          />
          <Notice message={error} />
          <Button label={t.guest.submit} loading={busy} onPress={submit} />
        </>
      )}
    </Screen>
  );
}
