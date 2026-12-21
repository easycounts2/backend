import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { t } from '@/i18n';
import { authErrorMessage, isCancellation } from '@/lib/authErrors';
import { signInWithApple, signInWithGoogle } from '@/lib/authActions';
import { useSocialProviders } from '@/lib/authProviders';
import { radius, space, useTheme } from '@/theme';

/**
 * Botones de Apple y Google, solo los que están activos en Supabase, con su separador «o».
 * En iPhone se usa el botón oficial de Apple (lo exige la App Store). Sin ninguno activo, no pinta nada.
 */
export function SocialSignIn({ onError }: { onError: (message: string | null) => void }) {
  const { scheme } = useTheme();
  const providers = useSocialProviders();
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const [nativeApple, setNativeApple] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setNativeApple);
  }, []);

  async function run(provider: 'apple' | 'google') {
    onError(null);
    setBusy(provider);
    try {
      await (provider === 'apple' ? signInWithApple() : signInWithGoogle());
    } catch (e) {
      if (!isCancellation(e)) onError(authErrorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  if (!providers.apple && !providers.google) return null;

  return (
    <View style={styles.wrap}>
      {!providers.apple ? null : nativeApple ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={
            scheme === 'dark'
              ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
              : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
          }
          cornerRadius={radius.pill}
          style={styles.apple}
          onPress={() => run('apple')}
        />
      ) : (
        <Button
          label={t.auth.continueWithApple}
          variant="secondary"
          loading={busy === 'apple'}
          onPress={() => run('apple')}
        />
      )}
      {providers.google ? (
        <Button
          label={t.auth.continueWithGoogle}
          variant="secondary"
          loading={busy === 'google'}
          disabled={busy !== null}
          onPress={() => run('google')}
        />
      ) : null}
      <OrDivider />
    </View>
  );
}

function OrDivider() {
  const { colors } = useTheme();
  return (
    <View style={styles.divider} importantForAccessibility="no-hide-descendants">
      <View style={[styles.line, { backgroundColor: colors.border }]} />
      <Text variant="caption" tone="muted">
        {t.auth.or}
      </Text>
      <View style={[styles.line, { backgroundColor: colors.border }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  apple: { height: 50, width: '100%' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
});
