import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AnimatedAmount, Button, Card, Screen, Text } from '@/components/ui';
import { formatCents } from '@/domain';
import { DEMO_EXPENSES, demoSummary } from '@/features/demo/data';
import { t } from '@/i18n';
import { track } from '@/lib/analytics';
import { isBackendConfigured } from '@/lib/env';
import { radius, space, useTheme } from '@/theme';

/** Demo sin registro: un piso de ejemplo, siempre marcado como datos inventados. */
export default function Demo() {
  const { colors } = useTheme();
  const d = t.demo;
  const { balances, transfers, pendingTotal } = useMemo(() => demoSummary(), []);
  const mine = balances.me;
  const label = mine > 0 ? d.owedToYou : mine < 0 ? d.youOwe : d.settled;

  useEffect(() => {
    track('demo_opened');
  }, []);

  return (
    <Screen>
      <View
        accessibilityRole="alert"
        style={[styles.banner, { borderColor: colors.accent, backgroundColor: colors.accentSoft }]}>
        <Text variant="caption">{d.banner}</Text>
      </View>

      <Text variant="title" accessibilityRole="header">
        {d.title}
      </Text>
      <Text tone="muted">{d.promise}</Text>

      <Card style={styles.hero}>
        <Text variant="label" tone="muted">
          {d.yourBalance}
        </Text>
        <Text variant="bodyStrong">{label}</Text>
        <AnimatedAmount cents={Math.abs(mine)} variant="display" />
      </Card>

      <Text variant="label" tone="muted">
        {d.expensesTitle}
      </Text>
      <Card>
        {DEMO_EXPENSES.map((e) => (
          <View key={e.id} style={styles.row}>
            <View style={styles.flex}>
              <Text variant="bodyStrong">{d.expenses[e.key]}</Text>
              <Text variant="caption" tone="muted">
                {e.paidBy === 'me' ? d.paidByYou : d.paidBy(d.members[e.paidBy])} ·{' '}
                {e.status === 'accepted' ? d.accepted : d.waiting(d.members[e.waitingFor ?? 'lucia'])}
              </Text>
            </View>
            <Text variant="bodyStrong" tone={e.status === 'pending' ? 'muted' : undefined}>
              {formatCents(e.amount)}
            </Text>
          </View>
        ))}
      </Card>
      <Text variant="caption" tone="muted">
        {d.pendingNote(formatCents(pendingTotal))} {d.splitNote}
      </Text>

      <Text variant="label" tone="muted">
        {d.transfersTitle}
      </Text>
      <Card>
        {transfers.map((tr) => (
          <Text key={`${tr.from}-${tr.to}`}>
            {d.transfer(
              d.members[tr.from as keyof typeof d.members],
              d.members[tr.to as keyof typeof d.members],
              formatCents(tr.amount),
            )}
          </Text>
        ))}
        <Text variant="caption" tone="muted">
          {d.transferNote}
        </Text>
      </Card>

      {isBackendConfigured ? <Button label={d.cta} onPress={() => router.replace('/registro')} /> : null}
      <Button
        label={d.back}
        variant="ghost"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/bienvenida'))}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  banner: { borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.md, padding: space.md },
  hero: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  flex: { flex: 1, gap: 2 },
});
