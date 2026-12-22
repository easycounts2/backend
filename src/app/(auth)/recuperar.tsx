import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button, Notice, Screen, Text, TextField } from '@/components/ui';
import { t } from '@/i18n';
import { authErrorMessage } from '@/lib/authErrors';
import { sendPasswordReset } from '@/lib/authActions';
import { validateEmail } from '@/lib/validation';
import { useCaptcha } from '@/components/captcha';

export default function ForgotPassword() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [busy, setBusy] = useState(false);
  const captcha = useCaptcha();
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const invalid = validateEmail(email);
    if (invalid) return setError(invalid);
    setError(null);
    setBusy(true);
    try {
      await sendPasswordReset(email, captcha.take());
      router.replace({ pathname: '/revisa-email', params: { email, motivo: 'recuperar' } });
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text variant="display" accessibilityRole="header">
        {t.auth.forgot.title}
      </Text>
      <Text tone="muted">{t.auth.forgot.body}</Text>
      <TextField
        label={t.auth.email}
        placeholder={t.auth.emailPlaceholder}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        onSubmitEditing={submit}
      />
      <Notice message={error} />
      {captcha.node}
      <Button label={t.auth.forgot.submit} loading={busy} disabled={!captcha.ready} onPress={submit} />
    </Screen>
  );
}
