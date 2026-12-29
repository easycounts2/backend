import { NewPasswordForm } from '@/components/NewPasswordForm';
import { Screen, Text } from '@/components/ui';
import { t } from '@/i18n';
import { goBackOr } from '@/lib/upFrom';

export default function ChangePassword() {
  return (
    <Screen title={t.auth.newPassword.changeTitle}>
      <Text variant="display" accessibilityRole="header">
        {t.auth.newPassword.changeTitle}
      </Text>
      <NewPasswordForm onDone={() => goBackOr('/ajustes')} />
    </Screen>
  );
}
