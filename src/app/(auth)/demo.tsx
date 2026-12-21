import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { EndCard, SettleMoment, SplitCircle, pendingGap } from '@/components/brand';
import { Button, Card, Odometer, Screen, Text } from '@/components/ui';
import { formatCents, type Transfer } from '@/domain';
import { acceptDemo, DEMO_EXPENSES, demoSummary } from '@/features/demo/data';
import { haptic } from '@/lib/haptics';
import { t } from '@/i18n';
import { track } from '@/lib/analytics';
import { isBackendConfigured } from '@/lib/env';
import { radius, space, useTheme } from '@/theme';

/** Demo sin registro: un piso de ejemplo, siempre marcado como datos inventados. */
export default function Demo() {
  const { colors } = useTheme();
  const d = t.demo;
  // Simulación local: aceptar y pagar en la demo cambia los saldos con las mismas reglas de la app.
  const [expenses, setExpenses] = useState(DEMO_EXPENSES);
  const [paid, setPaid] = useState<Transfer[]>([]);
  const [lastPaid, setLastPaid] = useState<Transfer | null>(null);
  const { balances, transfers, pendingTotal } = useMemo(() => demoSummary(expenses, paid), [expenses, paid]);
  const mine = balances.me;
  const label = mine > 0 ? d.owedToYou : mine < 0 ? d.youOwe : d.settled;
  const total = expenses.reduce((a, e) => a + e.amount, 0);
  const owed = Object.values(balances).reduce((a, v) => a + (v > 0 ? v : 0), 0);
  const square = owed === 0 && pendingTotal === 0;

  function accept(id: string) {
    haptic('sello');
    setExpenses((list) => acceptDemo(list, id));
  }
  // Vuelve al primer fotograma: la demo (y su grabación) hace bucle sin corte.
  function restart() {
    setExpenses(DEMO_EXPENSES);
    setPaid([]);
    setLastPaid(null);
  }
  function pay(tr: Transfer) {
    setLastPaid(tr);
    setPaid((list) => [...list, tr]);
  }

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
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text variant="label" tone="muted">
              {d.yourBalance}
            </Text>
            <Text variant="bodyStrong">{label}</Text>
          </View>
          {/* Estado del grupo: separado si hay pendientes, desalineado si falta liquidar. */}
          <SplitCircle
            size={44}
            apart={pendingGap(pendingTotal, total)}
            shift={pendingGap(owed, total - pendingTotal)}
            settle={square}
            label={square ? t.design.groupSquare : t.design.groupOpen(pendingTotal > 0 ? 1 : 0)}
          />
        </View>
        <Odometer cents={Math.abs(mine)} variant="display" />
      </Card>

      <Text variant="label" tone="muted">
        {d.expensesTitle}
      </Text>
      <Card>
        {expenses.map((e) => (
          <View key={e.id} style={styles.row}>
            <View style={styles.flex}>
              <Text variant="bodyStrong">{d.expenses[e.key]}</Text>
              <Text variant="caption" tone="muted">
                {e.paidBy === 'me' ? d.paidByYou : d.paidBy(d.members[e.paidBy])} ·{' '}
                {e.status === 'accepted' ? d.accepted : d.waiting(d.members[e.waitingFor ?? 'lucia'])}
              </Text>
            </View>
            <View style={styles.end}>
              <Text variant="bodyStrong" tone={e.status === 'pending' ? 'muted' : undefined}>
                {formatCents(e.amount)}
              </Text>
              {e.status === 'pending' ? (
                <Button
                  label={d.simulateAccept(d.members[e.waitingFor ?? 'lucia'])}
                  variant="secondary"
                  onPress={() => accept(e.id)}
                />
              ) : null}
            </View>
          </View>
        ))}
      </Card>
      <Text variant="caption" tone="muted">
        {pendingTotal > 0 ? `${d.pendingNote(formatCents(pendingTotal))} ` : ''}
        {d.splitNote}
      </Text>

      <Text variant="label" tone="muted">
        {d.transfersTitle}
      </Text>
      {lastPaid ? (
        <SettleMoment
          key={paid.length}
          cleared={transfers.length === 0}
          title={d.transfer(
            d.members[lastPaid.from as keyof typeof d.members],
            d.members[lastPaid.to as keyof typeof d.members],
            formatCents(lastPaid.amount),
          )}
          seal={d.allSquare}
        />
      ) : null}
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

      {square ? <EndCard slogan={d.slogan} restart={d.restart} onRestart={restart} /> : null}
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
  end: { alignItems: 'flex-end', gap: space.xs },
});
