import { router } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { type HostInstance, StyleSheet, type TextInput, View } from 'react-native';

import { useCaptcha } from '@/components/captcha';
import { AgeCheck } from '@/components/AgeCheck';
import { FormHead, HEAD_CIRCLE } from '@/components/FormHead';
import { LegalLine } from '@/components/LegalLine';
import { PasswordField } from '@/components/PasswordField';
import { SocialSignIn } from '@/components/SocialSignIn';
import { Button, Notice, Screen, TextField } from '@/components/ui';
import { filmBridge } from '@/features/film';
import { preloadFilm } from '@/features/film/source';
import { t } from '@/i18n';
import { analytics, track } from '@/lib/analytics';
import { signUpWithEmail } from '@/lib/authActions';
import { authErrorMessage } from '@/lib/authErrors';
import { useMotionAllowed } from '@/lib/motion';
import { validateEmail, validateName, validatePassword } from '@/lib/validation';
import { circle, space } from '@/theme';

type Field = 'name' | 'email' | 'password';

/**
 * Tres campos, la edad y un botón. Lo opcional (novedades, métricas) se pregunta después, con el primer grupo
 * ya creado (`ConsentCard`). El círculo de la cabecera sigue su camino hasta la película.
 */
export default function SignUp() {
  const [values, setValues] = useState<Record<Field, string>>({ name: '', email: '', password: '' });
  // Cada campo avisa al salir de él, no antes: nadie se equivoca mientras escribe.
  const [seen, setSeen] = useState<Partial<Record<Field, boolean>>>({});
  const [adult, setAdult] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const captcha = useCaptcha();
  const moving = useMotionAllowed();
  const head = useRef<HostInstance>(null);
  const email = useRef<ComponentRef<typeof TextInput>>(null);
  const password = useRef<ComponentRef<typeof TextInput>>(null);

  // Mide cuánto tarda el registro (objetivo: menos de 60 s). Solo se guarda si la persona da permiso.
  useEffect(() => {
    analytics.startTimer('signup');
    preloadFilm();
  }, []);

  const errors: Record<Field, string | null> = {
    name: validateName(values.name),
    email: validateEmail(values.email),
    password: validatePassword(values.password),
  };
  const missing = Object.values(errors).filter(Boolean).length + (adult ? 0 : 1);

  const field = (f: Field) => ({
    value: values[f],
    onChangeText: (v: string) => setValues((all) => ({ ...all, [f]: v })),
    onBlur: () => {
      if (values[f]) setSeen((all) => ({ ...all, [f]: true }));
    },
    error: seen[f] ? errors[f] : null,
  });

  async function submit() {
    setSeen({ name: true, email: true, password: true });
    setTried(true);
    setError(null);
    if (missing) return;
    setBusy(true);
    // Antes de entrar: después, esta pantalla ya no existe y no hay desde dónde salir.
    const from = await where(head.current);
    try {
      const { needsConfirmation } = await signUpWithEmail({
        ...values,
        marketing: false,
        captchaToken: captcha.take(),
      });
      if (!needsConfirmation && moving && from) filmBridge.start(from);
      track('signup_completed', { method: 'email', duration: analytics.stopTimer('signup') });
      if (needsConfirmation)
        router.replace({ pathname: '/revisa-email', params: { email: values.email, motivo: 'registro' } });
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <FormHead title={t.auth.signUp.title} left={missing / 4} circleRef={head} />
      <SocialSignIn onError={setError} />
      <View style={styles.form}>
        <TextField
          {...field('name')}
          label={t.auth.name}
          hint={t.auth.nameHint}
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => email.current?.focus()}
        />
        <TextField
          {...field('email')}
          ref={email}
          label={t.auth.email}
          reserve
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => password.current?.focus()}
        />
        <PasswordField
          {...field('password')}
          ref={password}
          label={t.auth.password}
          autoComplete="new-password"
          textContentType="newPassword"
          hint={t.auth.passwordHint}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
        />
        <AgeCheck checked={adult} onChange={setAdult} missing={tried} />
        {captcha.node}
        <View style={styles.action}>
          <Button label={t.auth.signUp.submit} loading={busy} disabled={!captcha.ready} onPress={() => void submit()} />
          <Notice message={error} />
          <LegalLine action={t.auth.signUp.submit} />
        </View>
        <Button label={t.auth.signUp.haveAccount} variant="ghost" onPress={() => router.replace('/acceso')} />
      </View>
    </Screen>
  );
}

/** Centro y radio del círculo de la cabecera. Si no se puede medir, no hay viaje y no pasa nada. */
function where(node: HostInstance | null): Promise<{ x: number; y: number; r: number; gap: number } | null> {
  return new Promise((done) => {
    if (!node) return done(null);
    const late = setTimeout(() => done(null), 100);
    node.measureInWindow((x, y, w, h) => {
      clearTimeout(late);
      done(w && h ? { x: x + w / 2, y: y + h / 2, r: HEAD_CIRCLE / 2, gap: circle.gap } : null);
    });
  });
}

const styles = StyleSheet.create({ form: { gap: space.md }, action: { gap: space.md } });
