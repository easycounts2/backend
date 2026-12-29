import * as Linking from 'expo-linking';
import { router, Stack } from 'expo-router';

import { Button, ListRow, Screen, Section, Text } from '@/components/ui';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { env } from '@/lib/env';

/**
 * Cómo borrar la cuenta, sin tener que entrar. Google Play pide esta dirección pública en la ficha.
 * El borrado de verdad está en Ajustes: aquí se explica y se lleva hasta él.
 */
export default function DeleteAccountHelp() {
  const { session } = useAuth();
  const d = t.deleteHelp;
  const email = env.EXPO_PUBLIC_CONTACT_EMAIL;
  return (
    <Screen title={d.title}>
      <Stack.Screen options={{ title: d.title }} />
      <Text variant="display" accessibilityRole="header">
        {d.title}
      </Text>
      <Section label={d.how} inset>
        {d.steps.map((step, i) => (
          <Text key={step}>{`${i + 1}. ${step}`}</Text>
        ))}
      </Section>
      <Section label={d.goes} inset>
        <Text>{d.goesBody}</Text>
      </Section>
      <Section label={d.stays} inset>
        <Text>{d.staysBody}</Text>
      </Section>
      {session ? (
        <Button label={d.now} variant="secondary" onPress={() => router.push('/perfil/borrar-cuenta')} />
      ) : (
        <Button label={d.signIn} variant="secondary" onPress={() => router.push('/acceso')} />
      )}
      {email ? <ListRow label={d.cannot} hint={email} onPress={() => void Linking.openURL(`mailto:${email}`)} /> : null}
    </Screen>
  );
}
