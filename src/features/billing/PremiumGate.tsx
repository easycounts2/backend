import { router, Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { SplitCircle } from '@/components/brand';
import { Button, Card, Screen, Text } from '@/components/ui';
import { t } from '@/i18n';
import { space } from '@/theme';

import { useGroupBilling } from './hooks';
import type { PremiumFeature } from './plans';

/**
 * Enseña la pantalla si el grupo tiene Premium (o si la monetización está apagada).
 * Si no, explica qué hace la función y lleva al pase del grupo. Nunca oculta datos ya guardados.
 */
export function PremiumGate({
  groupId,
  feature,
  children,
}: {
  groupId: string | undefined;
  feature: PremiumFeature;
  children: ReactNode;
}) {
  const billing = useGroupBilling(groupId);
  if (billing.premium) return <>{children}</>;
  const p = t.premium;
  return (
    <Screen>
      <Stack.Screen options={{ title: p.title }} />
      <Card style={styles.card}>
        <SplitCircle size={56} fraction={0.5} />
        <Text variant="title" style={styles.center}>
          {p.features[feature]}
        </Text>
        <Text tone="muted" style={styles.center}>
          {p.gateBody}
        </Text>
        <Button
          label={p.seePass}
          onPress={() => router.push({ pathname: '/grupos/[id]/premium', params: { id: groupId ?? '' } })}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: space.md },
  center: { textAlign: 'center' },
});
