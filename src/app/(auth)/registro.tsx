import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormHead } from '@/components/FormHead';
import { PasswordField } from '@/components/PasswordField';
import { SocialSignIn } from '@/components/SocialSignIn';
import { Button, Checkbox, Notice, Screen, TextField } from '@/components/ui';
import { preloadFilm } from '@/features/entrance/FilmPlayer';
import { t } from '@/i18n';
import { authErrorMessage } from '@/lib/authErrors';
import { analytics, track } from '@/lib/analytics';
import { signUpWithEmail } from '@/lib/authActions';
import { validateEmail, validateName, validatePassword } from '@/lib/validation';
import { space } from '@/theme';
import { useCaptcha } from '@/components/captcha';

export default function SignUp() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [metrics, setMetrics] = useState(false);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const captcha = useCaptcha();
  const [error, setError] = useState<string | null>(null);

  // Mide cuánto tarda el registro (objetivo: menos de 60 s). Solo se guarda si la persona da permiso.
  useEffect(() => {
    analytics.startTimer('signup');
    // La película se descarga mientras se rellena esto: al crear la cuenta ya está.
    preloadFilm();
  }, []);

  const errors = {
    name: validateName(name),
    email: validateEmail(email),
    password: validatePassword(password),
    terms: terms ? null : t.auth.validation.termsRequired,
  };
  const valid = !errors.name && !errors.email && !errors.password && !errors.terms;

  async function submit() {
    setTouched(true);
    setError(null);
    if (!valid) return;
    setBusy(true);
    try {
      const { needsConfirmation } = await signUpWithEmail({
        name,
        email,
        password,
        marketing,
        captchaToken: captcha.take(),
      });
      await analytics.setConsent(metrics).catch(() => undefined);
      track('signup_completed', { method: 'email', duration: analytics.stopTimer('signup') });
      if (needsConfirmation) router.replace({ pathname: '/revisa-email', params: { email, motivo: 'registro' } });
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <FormHead title={t.auth.signUp.title} left={Object.values(errors).filter(Boolean).length / 4} />
      <SocialSignIn onError={setError} />
      <View style={styles.form}>
        <TextField
          label={t.auth.name}
          placeholder={t.auth.namePlaceholder}
          value={name}
          onChangeText={setName}
          autoComplete="name"
          textContentType="name"
          error={touched ? errors.name : null}
        />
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
        <Checkbox
          label={t.consent.termsAndPrivacy}
          checked={terms}
          onChange={setTerms}
          action={{ label: t.consent.read, onPress: () => router.push('/legal/condiciones') }}
        />
        <Checkbox label={t.consent.marketing} checked={marketing} onChange={setMarketing} />
        <Checkbox label={t.consent.analytics} checked={metrics} onChange={setMetrics} />
        {touched && errors.terms ? <Notice message={errors.terms} /> : null}
        <Notice message={error} />
        {captcha.node}
        <Button label={t.auth.signUp.submit} loading={busy} disabled={!captcha.ready} onPress={submit} />
        <Button label={t.auth.signUp.haveAccount} variant="ghost" onPress={() => router.replace('/acceso')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ form: { gap: space.lg } });
