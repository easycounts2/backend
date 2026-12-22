import { router } from 'expo-router';

import { NewPasswordForm } from '@/components/NewPasswordForm';
import { Screen, Text } from '@/components/ui';
import { t } from '@/i18n';

export default function ChangePassword() {
  return (
    <Screen>
      <Text variant="display" accessibilityRole="header">
        {t.auth.newPassword.changeTitle}
      </Text>
      <NewPasswordForm onDone={() => router.back()} />
    </Screen>
  );
}
