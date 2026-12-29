import { useLocalSearchParams } from 'expo-router';

import { Button, Card, Screen, Text } from '@/components/ui';
import { t } from '@/i18n';
import { goBackOr } from '@/lib/upFrom';

/** Condiciones y privacidad. Texto provisional hasta la fase 5 (textos legales definitivos). */
export default function LegalDoc() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const isPrivacy = doc === 'privacidad';
  return (
    <Screen title={isPrivacy ? t.legal.privacy : t.legal.terms}>
      <Text variant="title">{isPrivacy ? t.legal.privacy : t.legal.terms}</Text>
      <Card>
        <Text variant="caption" tone="muted">
          {t.legal.draft}
        </Text>
      </Card>
      {(isPrivacy ? t.legal.privacyBody : t.legal.termsBody).split('\n\n').map((p) => (
        <Text key={p.slice(0, 40)}>{p}</Text>
      ))}
      <Button label={t.common.back} variant="ghost" onPress={() => goBackOr('/')} />
    </Screen>
  );
}
