import { Button, Card, Screen, Text } from '@/components/ui';
import { t } from '@/i18n/es';
import { useAuth } from '@/lib/auth';
import { env, isBackendConfigured } from '@/lib/env';

/** Perfil. En la fase 1: datos, seguridad (PIN/biometría), privacidad, borrar cuenta. */
export default function Profile() {
  const { session, signOut } = useAuth();
  return (
    <Screen>
      <Text variant="title">{t.profile.title}</Text>
      <Card style={{ gap: 6 }}>
        <Text variant="bodyStrong">{session?.user.email ?? 'Sin sesión'}</Text>
        {!isBackendConfigured ? <Text tone="muted">{t.profile.localMode}</Text> : null}
        <Text variant="caption" tone="muted">
          Entorno: {env.EXPO_PUBLIC_APP_ENV}
        </Text>
      </Card>
      <Button label="Cerrar sesión" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
