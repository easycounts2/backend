import { router, useLocalSearchParams } from 'expo-router';

import { Button, Card, Screen, Text } from '@/components/ui';
import { t } from '@/i18n/es';

/** Condiciones y privacidad. Texto provisional hasta la fase 5 (textos legales definitivos). */
export default function LegalDoc() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const isPrivacy = doc === 'privacidad';
  return (
    <Screen>
      <Text variant="title">{isPrivacy ? t.legal.privacy : t.legal.terms}</Text>
      <Card>
        <Text variant="caption" tone="muted">
          {t.legal.draft}
        </Text>
      </Card>
      <Text>{isPrivacy ? t.legal.privacyBody : t.legal.termsBody}</Text>
      <Button
        label={t.legal.close}
        variant="secondary"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
    </Screen>
  );
}
