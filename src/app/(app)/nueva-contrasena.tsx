import { router } from 'expo-router';

import { NewPasswordForm } from '@/components/NewPasswordForm';
import { Screen, Text } from '@/components/ui';
import { t } from '@/i18n/es';
import { useAuth } from '@/lib/auth';

/** Se llega desde el enlace de "recuperar contraseña". */
export default function RecoverPassword() {
  const { setPasswordRecovery, signOut } = useAuth();
  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">
        {t.auth.newPassword.title}
      </Text>
      <NewPasswordForm
        onDone={() => {
          setPasswordRecovery(false);
          router.replace('/');
        }}
      />
      <Text variant="caption" tone="muted" onPress={signOut} accessibilityRole="button">
        {t.consent.signOut}
      </Text>
    </Screen>
  );
}
