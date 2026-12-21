import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Odometer } from '@/components/ui/Odometer';
import { Text } from '@/components/ui/Text';
import type { CurrencyCode } from '@/domain';
import { haptic } from '@/lib/haptics';
import { useMotionAllowed } from '@/lib/motion';
import { motion, space } from '@/theme';

import { SplitCircle } from './SplitCircle';

/**
 * Aprobación en dos segundos: al aceptar, las mitades se sellan y tu parte entra en el saldo
 * rodando desde 0 hasta su valor exacto. Es la confirmación, no un premio: no hay rachas ni puntos.
 */
export function ApprovalSeal({
  shareCents,
  currency,
  title,
  body,
}: {
  shareCents: number;
  currency: CurrencyCode;
  title: string;
  body: string;
}) {
  const ok = useMotionAllowed();
  const [shown, setShown] = useState(ok ? 0 : shareCents);
  useEffect(() => {
    haptic('sello');
    if (!ok) return;
    const id = setTimeout(() => setShown(shareCents), motion.fast);
    return () => clearTimeout(id);
  }, [ok, shareCents]);
  return (
    <Card style={styles.card}>
      <SplitCircle
        size={40}
        apart={shown === shareCents ? 0 : 0.6}
        fold={shown === shareCents ? 0 : 0.8}
        settle={shown === shareCents}
      />
      <View style={styles.text}>
        <Text variant="label" tone="primary" accessibilityLiveRegion="polite">
          {title}
        </Text>
        <Odometer cents={shown} currency={currency} variant="heading" />
        <Text variant="caption" tone="muted">
          {body}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  text: { flex: 1, gap: space.xs },
});
