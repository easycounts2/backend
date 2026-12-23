import * as Linking from 'expo-linking';
import { Stack } from 'expo-router';
import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, ListRow, Rule, Screen, Section, Text } from '@/components/ui';
import { useQuickExit } from '@/features/safety/QuickExit';
import { t } from '@/i18n';
import { goBackOr } from '@/lib/upFrom';
import { space } from '@/theme';

/** Los teléfonos son del Ministerio de Igualdad (016, comprobado el 22/12/2026) y el 112 de emergencias. */
const CALLS = [
  { key: 'emergency', url: 'tel:112' },
  { key: 'help', url: 'tel:016' },
  { key: 'whatsapp', url: 'https://wa.me/34600000016' },
  { key: 'email', url: 'mailto:016-online@igualdad.gob.es' },
] as const;

/** Ayuda y ajustes para quien comparte gastos con alguien que le da miedo. Se abre con o sin cuenta. */
export default function Safety() {
  const exit = useQuickExit();
  const s = t.safety;
  return (
    <Screen>
      <Stack.Screen options={{ title: s.title }} />
      <Text variant="display" accessibilityRole="header">
        {s.title}
      </Text>
      <Text tone="muted">{s.intro}</Text>

      <Section label={s.exit.section}>
        <ListRow label={s.exit.toggle} hint={s.exit.hint} value={exit.enabled} onValueChange={exit.setEnabled} />
      </Section>

      <Section label={s.calls.section}>
        {CALLS.map((c) => (
          <Fragment key={c.key}>
            <ListRow label={s.calls[c.key]} hint={s.calls.hints[c.key]} onPress={() => void Linking.openURL(c.url)} />
            <Rule />
          </Fragment>
        ))}
        <Text variant="caption" tone="muted" style={styles.note}>
          {s.calls.trace}
        </Text>
      </Section>

      <Section label={s.options.section}>
        {s.options.items.map((o) => (
          <View key={o.title} style={styles.item}>
            <Text variant="bodyStrong">{o.title}</Text>
            <Text tone="muted">{o.body}</Text>
          </View>
        ))}
      </Section>

      <Section label={s.sees.section}>
        {s.sees.items.map((line) => (
          <Text key={line} style={styles.note}>
            {line}
          </Text>
        ))}
      </Section>

      <Text variant="caption" tone="muted">
        {s.notStored}
      </Text>
      <Button label={t.common.back} variant="secondary" onPress={() => goBackOr('/')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: { gap: space.xs, paddingVertical: space.md },
  note: { paddingVertical: space.sm },
});
