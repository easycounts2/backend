import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/components/CategoryIcon';
import { EndCard, panelState, pendingGap, StatePanel } from '@/components/brand';
import { Button, Card, Screen, Text } from '@/components/ui';
import { formatCents, type Transfer } from '@/domain';
import { acceptDemo, DEMO_EXPENSES, demoSummary } from '@/features/demo/data';
import { haptic } from '@/lib/haptics';
import { t } from '@/i18n';
import { track } from '@/lib/analytics';
import { isBackendConfigured } from '@/lib/env';
import { radius, space, useTheme } from '@/theme';

const DEMO_CATEGORY = {
  dinner: 'restaurantes',
  groceries: 'supermercado',
  internet: 'casa',
  cleaning: 'casa',
} as const;

/** Demo sin registro: un piso de ejemplo, siempre marcado como datos inventados. */
export default function Demo() {
  const { colors } = useTheme();
  const d = t.demo;
  // Simulación local: aceptar y pagar en la demo cambia los saldos con las mismas reglas de la app.
  const [expenses, setExpenses] = useState(DEMO_EXPENSES);
  const [paid, setPaid] = useState<Transfer[]>([]);
  const { balances, transfers, pendingTotal } = useMemo(() => demoSummary(expenses, paid), [expenses, paid]);
  const mine = balances.me;
  const total = expenses.reduce((a, e) => a + e.amount, 0);
  const owed = Object.values(balances).reduce((a, v) => a + (v > 0 ? v : 0), 0);
  const pendingCount = expenses.filter((e) => e.status === 'pending').length;
  const square = owed === 0 && pendingTotal === 0;

  function accept(id: string) {
    haptic('sello');
    setExpenses((list) => acceptDemo(list, id));
  }
  // Vuelve al primer fotograma: la demo (y su grabación) hace bucle sin corte.
  function restart() {
    setExpenses(DEMO_EXPENSES);
    setPaid([]);
  }
  function pay(tr: Transfer) {
    haptic(transfers.length === 1 && pendingTotal === 0 ? 'aldia' : 'sello');
    setPaid((list) => [...list, tr]);
  }

  useEffect(() => {
    track('demo_opened');
  }, []);

  const payments =
    transfers.length === 0 ? null : (
      <>
        <Text variant="label" tone="muted">
          {d.transfersTitle}
        </Text>
        <Card>
          {transfers.map((tr) => (
            <View key={`${tr.from}-${tr.to}`} style={styles.row}>
              <Text style={styles.flex}>
                {d.transfer(
                  d.members[tr.from as keyof typeof d.members],
                  d.members[tr.to as keyof typeof d.members],
                  formatCents(tr.amount),
                )}
              </Text>
              <Button label={d.simulatePay} variant="secondary" onPress={() => pay(tr)} />
            </View>
          ))}
          <Text variant="caption" tone="muted">
            {d.transferNote}
          </Text>
        </Card>
      </>
    );

  return (
    <Screen>
      <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: colors.surfaceMuted }]}>
        <Text variant="caption">{d.banner}</Text>
      </View>

      <Text variant="title" accessibilityRole="header">
        {d.title}
      </Text>
      <Text tone="muted">{d.promise}</Text>

      {/* La historia sin sonido: menta (pendiente) → pino (por liquidar) → albaricoque (al día). */}
      <StatePanel
        state={panelState({ expenses: expenses.length, pending: pendingCount, square })}
        cents={mine}
        pending={pendingCount}
        apart={pendingGap(pendingTotal, total)}
        shift={pendingGap(owed, total - pendingTotal)}
      />

      {/* Lo siguiente que toca va justo debajo del saldo, para ver el color cambiar al pulsar. */}
      {square ? <EndCard slogan={d.slogan} restart={d.restart} onRestart={restart} /> : null}
      {pendingCount > 0 ? null : payments}
      <Text variant="label" tone="muted">
        {d.expensesTitle}
      </Text>
      <Card>
        {expenses.map((e) => (
          <View key={e.id} style={styles.expense}>
            <View style={styles.row}>
              <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
                <CategoryIcon name={DEMO_CATEGORY[e.key]} color={colors.primary} />
              </View>
              <View style={styles.flex}>
                <Text variant="bodyStrong">{d.expenses[e.key]}</Text>
                <Text variant="caption" tone="muted">
                  {e.paidBy === 'me' ? d.paidByYou : d.paidBy(d.members[e.paidBy])} ·{' '}
                  {e.status === 'accepted' ? d.accepted : d.waiting(d.members[e.waitingFor ?? 'lucia'])}
                </Text>
              </View>
              <Text variant="amount" tone={e.status === 'pending' ? 'muted' : undefined}>
                {formatCents(e.amount)}
              </Text>
            </View>
            {e.status === 'pending' ? (
              <Button
                label={d.simulateAccept(d.members[e.waitingFor ?? 'lucia'])}
                variant="accent"
                onPress={() => accept(e.id)}
              />
            ) : null}
          </View>
        ))}
      </Card>
      <Text variant="caption" tone="muted">
        {pendingTotal > 0 ? `${d.pendingNote(formatCents(pendingTotal))} ` : ''}
        {d.splitNote}
      </Text>
      {pendingCount > 0 ? payments : null}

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
  banner: { borderRadius: radius.field, padding: space.md },
  expense: { gap: space.xs, paddingBottom: space.xs },
  icon: { width: 40, height: 40, borderRadius: radius.field, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  flex: { flex: 1, gap: 2 },
});
