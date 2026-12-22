import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormHead } from '@/components/FormHead';
import { PasswordField } from '@/components/PasswordField';
import { SocialSignIn } from '@/components/SocialSignIn';
import { Button, Notice, Screen, TextField } from '@/components/ui';
import { t } from '@/i18n';
import { authErrorMessage } from '@/lib/authErrors';
import { signInWithEmail } from '@/lib/authActions';
import { validateEmail } from '@/lib/validation';
import { space } from '@/theme';
import { useCaptcha } from '@/components/captcha';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const captcha = useCaptcha();
  const [error, setError] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);

  async function submit() {
    setError(null);
    setUnconfirmed(false);
    const emailError = validateEmail(email);
    if (emailError || !password) return setError(emailError ?? t.auth.errors.invalidCredentials);
    setBusy(true);
    try {
      await signInWithEmail(email, password, captcha.take());
      // La navegación la hace el layout raíz al detectar la sesión.
    } catch (e) {
      setError(authErrorMessage(e));
      setUnconfirmed((e as { code?: string }).code === 'email_not_confirmed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <FormHead title={t.auth.signIn.title} left={((validateEmail(email) ? 1 : 0) + (password ? 0 : 1)) / 2} />
      <SocialSignIn onError={setError} />
      <View style={styles.form}>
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
        />
        <PasswordField
          label={t.auth.password}
          value={password}
          onChangeText={setPassword}
          autoComplete="current-password"
          textContentType="password"
          onSubmitEditing={submit}
        />
        <Notice message={error} />
        {unconfirmed ? (
          <Button
            label={t.auth.checkEmail.resend}
            variant="secondary"
            onPress={() => router.push({ pathname: '/revisa-email', params: { email, motivo: 'registro' } })}
          />
        ) : null}
        {captcha.node}
        <Button label={t.auth.signIn.submit} loading={busy} disabled={!captcha.ready} onPress={submit} />
        <Button
          label={t.auth.signIn.forgot}
          variant="ghost"
          onPress={() => router.push({ pathname: '/recuperar', params: { email } })}
        />
        <Button label={t.auth.signIn.noAccount} variant="ghost" onPress={() => router.replace('/registro')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ form: { gap: space.lg } });
