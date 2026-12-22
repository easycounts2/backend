import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Logo, Notice, Screen, Text } from '@/components/ui';
import { preloadFilm } from '@/features/film/source';
import { t } from '@/i18n';
import { authErrorMessage } from '@/lib/authErrors';
import { resendConfirmation, sendPasswordReset } from '@/lib/authActions';
import { space } from '@/theme';
import { useCaptcha } from '@/components/captcha';

/** Tras registrarse o pedir recuperar la contraseña: "mira tu email". */
export default function CheckEmail() {
  const { email = '', motivo } = useLocalSearchParams<{ email?: string; motivo?: 'registro' | 'recuperar' }>();
  const isReset = motivo === 'recuperar';
  const [busy, setBusy] = useState(false);
  const captcha = useCaptcha();
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  // Si recarga mientras espera el email, la descarga de la película sigue donde estaba.
  useEffect(() => {
    if (!isReset) preloadFilm();
  }, [isReset]);

  async function resend() {
    setBusy(true);
    setNotice(null);
    try {
      const token = captcha.take();
      await (isReset ? sendPasswordReset(email, token) : resendConfirmation(email, token));
      setNotice({ message: t.auth.checkEmail.resent, tone: 'info' });
    } catch (e) {
      setNotice({ message: authErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.hero}>
        <Logo size={64} />
        <Text variant="display" accessibilityRole="header" style={styles.center}>
          {t.auth.checkEmail.title}
        </Text>
        <Text tone="muted" style={styles.center}>
          {isReset ? t.auth.checkEmail.bodyReset(email) : t.auth.checkEmail.bodySignUp(email)}
        </Text>
      </View>
      <Notice message={notice?.message} tone={notice?.tone} />
      {captcha.node}
      <Button
        label={t.auth.checkEmail.resend}
        variant="secondary"
        loading={busy}
        disabled={!captcha.ready}
        onPress={resend}
      />
      <Button label={t.auth.checkEmail.back} variant="ghost" onPress={() => router.replace('/acceso')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, paddingVertical: space.xxxl },
  center: { textAlign: 'center' },
});
