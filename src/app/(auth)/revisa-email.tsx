import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Logo, Notice, Screen, Text } from '@/components/ui';
import { t } from '@/i18n/es';
import { authErrorMessage } from '@/lib/authErrors';
import { resendConfirmation, sendPasswordReset } from '@/lib/authActions';
import { space } from '@/theme';

/** Tras registrarse o pedir recuperar la contraseña: "mira tu email". */
export default function CheckEmail() {
  const { email = '', motivo } = useLocalSearchParams<{ email?: string; motivo?: 'registro' | 'recuperar' }>();
  const isReset = motivo === 'recuperar';
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  async function resend() {
    setBusy(true);
    setNotice(null);
    try {
      await (isReset ? sendPasswordReset(email) : resendConfirmation(email));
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
        <Text variant="title" accessibilityRole="header" style={styles.center}>
          {t.auth.checkEmail.title}
        </Text>
        <Text tone="muted" style={styles.center}>
          {isReset ? t.auth.checkEmail.bodyReset(email) : t.auth.checkEmail.bodySignUp(email)}
        </Text>
      </View>
      <Notice message={notice?.message} tone={notice?.tone} />
      <Button label={t.auth.checkEmail.resend} variant="secondary" loading={busy} onPress={resend} />
      <Button label={t.auth.checkEmail.back} variant="ghost" onPress={() => router.replace('/acceso')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, paddingVertical: space.xxxl },
  center: { textAlign: 'center' },
});
