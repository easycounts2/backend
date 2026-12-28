import * as Linking from 'expo-linking';
import { router, Stack } from 'expo-router';
import { Fragment, useState } from 'react';

import { ListRow, Rule, Screen, Section, Text } from '@/components/ui';
import { useReportChannel } from '@/features/reports/api';
import { t } from '@/i18n';
import { env } from '@/lib/env';

/** Dudas frecuentes. Pública: también para quien no consigue entrar. */
export default function Help() {
  const h = t.help;
  const [open, setOpen] = useState<string | null>(null);
  const channel = useReportChannel();
  const email = env.EXPO_PUBLIC_CONTACT_EMAIL ?? channel?.email;
  return (
    <Screen title={h.title}>
      <Stack.Screen options={{ title: h.title }} />
      <Text variant="display" accessibilityRole="header">
        {h.title}
      </Text>
      <Text tone="muted">{h.intro}</Text>
      <Section>
        {h.items.map(({ q, a }) => (
          <Fragment key={q}>
            <ListRow
              label={q}
              hint={open === q ? a : undefined}
              expanded={open === q}
              onPress={() => setOpen(open === q ? null : q)}
            />
            <Rule />
          </Fragment>
        ))}
        <ListRow label={h.delete} hint={h.deleteHint} onPress={() => router.push('/borrar-cuenta')} />
        <Rule />
        <ListRow label={t.safety.open} hint={t.safety.openHint} onPress={() => router.push('/seguridad')} />
        {channel?.open ? (
          <>
            <Rule />
            <ListRow label={t.reports.title} hint={t.reports.helpHint} onPress={() => router.push('/denunciar')} />
          </>
        ) : null}
      </Section>
      {email ? (
        <Section>
          <ListRow label={h.contact} hint={email} onPress={() => void Linking.openURL(`mailto:${email}`)} />
        </Section>
      ) : (
        <Text variant="caption" tone="muted">
          {h.noContact}
        </Text>
      )}
    </Screen>
  );
}
