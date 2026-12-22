import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Text } from '@/components/ui';
import { t } from '@/i18n';

/** La única línea legal: qué se acepta al pulsar el botón, con los dos textos a un toque. */
export function LegalLine({ action }: { action: string }) {
  const c = t.consent;
  return (
    <Text variant="caption" tone="muted" style={styles.line}>
      {c.line(action)}
      <Link label={c.termsLink} to="/legal/condiciones" />
      {c.lineMiddle}
      <Link label={c.privacyLink} to="/legal/privacidad" />.
    </Text>
  );
}

function Link({ label, to }: { label: string; to: '/legal/condiciones' | '/legal/privacidad' }) {
  return (
    <Text variant="caption" tone="primary" accessibilityRole="link" style={styles.link} onPress={() => router.push(to)}>
      {label}
    </Text>
  );
}

const styles = StyleSheet.create({
  // Interlineado amplio: los enlaces van dentro del texto y tienen que poder tocarse con el dedo.
  line: { lineHeight: 26 },
  link: { textDecorationLine: 'underline', lineHeight: 26 },
});
