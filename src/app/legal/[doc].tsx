import { useLocalSearchParams } from 'expo-router';

import { Card, Screen, Text } from '@/components/ui';
import { t } from '@/i18n';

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
      <Text>{isPrivacy ? t.legal.privacyBody : t.legal.termsBody}</Text>
    </Screen>
  );
}
