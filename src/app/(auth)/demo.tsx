import { router } from 'expo-router';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CircleFace, LivingCircle, pendingGap, useCircleSize } from '@/components/brand';
import { Button, Columns, Rule, Screen, Section, Text } from '@/components/ui';
import { formatCents, type Transfer } from '@/domain';
import { acceptDemo, DEMO_EXPENSES, demoSummary } from '@/features/demo/data';
import { haptic } from '@/lib/haptics';
import { t } from '@/i18n';
import { track } from '@/lib/analytics';
import { isBackendConfigured } from '@/lib/env';
import { space } from '@/theme';

/** Demo sin registro: un piso de ejemplo, siempre marcado como datos inventados. */
export default function Demo() {
  const size = useCircleSize(420);
  const d = t.demo;
  // Simulación local: aceptar y pagar en la demo cambia los saldos con las mismas reglas de la app.
  const [expenses, setExpenses] = useState(DEMO_EXPENSES);
  const [paid, setPaid] = useState<Transfer[]>([]);
  const { balances, transfers, pendingTotal } = useMemo(() => demoSummary(expenses, paid), [expenses, paid]);
  const mine = balances.me;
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
  }
  function pay(tr: Transfer) {
    // El último pago lo hace notar el círculo al cerrarse.
    if (transfers.length > 1) haptic('sello');
    setPaid((list) => [...list, tr]);
  }

  useEffect(() => {
    track('demo_opened');
  }, []);

  const next = expenses.find((e) => e.status === 'pending');
  const transfer = next ? undefined : (transfers.find((x) => x.from === 'me' || x.to === 'me') ?? transfers[0]);
  const names = d.members;
  const c = t.circle;
  const who = (m: string) => names[m as keyof typeof names];
  const act = next ? () => accept(next.id) : transfer ? () => pay(transfer) : undefined;
  const low = next
    ? { label: d.waiting(who(next.waitingFor ?? 'lucia')), word: d.expenses[next.key], line: formatCents(next.amount) }
    : transfer
      ? transfer.from === 'me'
        ? { label: c.iPay, word: who(transfer.to), line: formatCents(transfer.amount) }
        : transfer.to === 'me'
          ? { label: c.paysMe, word: who(transfer.from), line: formatCents(transfer.amount) }
          : { label: c.pays(who(transfer.from)), word: who(transfer.to), line: formatCents(transfer.amount) }
      : { label: c.squareLabel, word: c.squareTitle, line: null };
  const action = next
    ? d.simulateAccept(who(next.waitingFor ?? 'lucia'))
    : transfer
      ? d.simulatePay
      : isBackendConfigured
        ? d.cta
        : d.restart;

  return (
    <Screen
      wide
      dock={
        <Button label={action} onPress={act ?? (isBackendConfigured ? () => router.replace('/registro') : restart)} />
      }>
      <Columns
        lead={
          <>
            <View>
              <Text variant="label" tone="muted" accessibilityRole="alert">
                {d.tag}
              </Text>
              <Text variant="display" accessibilityRole="header">
                {d.title}
              </Text>
            </View>
            {/* La historia sin sonido: abierto, desalineado, entero. Aquí juntar las mitades sí decide: es de mentira. */}
            <View style={styles.circle}>
              <LivingCircle
                size={size}
                open={square ? 0 : Math.max(0.55, pendingGap(pendingTotal, total))}
                shift={square ? 0 : pendingGap(owed, total - pendingTotal)}
                onJoin={act}
                top={{
                  label: square ? t.design.square : `${d.yourBalance}: ${formatCents(mine)}`,
                  children: (
                    <CircleFace
                      size={size}
                      height={size / 2}
                      side="top"
                      label={
                        square ? c.allOfYou : mine > 0 ? t.design.inFavor : mine < 0 ? t.design.toPay : t.design.even
                      }
                      word={square ? t.design.square : undefined}
                      cents={Math.abs(mine)}
                    />
                  ),
                }}
                bottom={{
                  label: [low.label, low.word, low.line].filter(Boolean).join('. '),
                  onPress: act,
                  children: (
                    <CircleFace size={size} height={size / 2} side="bottom" {...low} hint={act ? c.joinDemo : null} />
                  ),
                }}
              />
            </View>
            {square ? (
              <View style={styles.end}>
                <Text variant="heading" style={styles.center}>
                  {d.slogan}
                </Text>
                {isBackendConfigured ? <Button label={d.restart} variant="ghost" onPress={restart} /> : null}
              </View>
            ) : null}
          </>
        }>
        <Section label={d.expensesTitle}>
          {expenses.map((e) => (
            <Fragment key={e.id}>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Text variant="bodyStrong">{d.expenses[e.key]}</Text>
                  <Text variant="caption" tone="muted">
                    {e.paidBy === 'me' ? d.paidByYou : d.paidBy(who(e.paidBy))} ·{' '}
                    {e.status === 'accepted' ? d.accepted : d.waiting(who(e.waitingFor ?? 'lucia'))}
                  </Text>
                </View>
                <Text variant="amount" tone={e.status === 'pending' ? 'muted' : undefined}>
                  {formatCents(e.amount)}
                </Text>
              </View>
              <Rule />
            </Fragment>
          ))}
        </Section>
        {transfers.length ? (
          <Section label={d.transfersTitle}>
            {transfers.map((tr) => (
              <Fragment key={`${tr.from}-${tr.to}`}>
                <View style={styles.row}>
                  <Text variant="bodyStrong" style={styles.flex}>
                    {tr.to === 'me'
                      ? d.paysYou(who(tr.from))
                      : tr.from === 'me'
                        ? d.youPay(who(tr.to))
                        : t.expenses.balances.pays(who(tr.from), who(tr.to))}
                  </Text>
                  <Text variant="amount">{formatCents(tr.amount)}</Text>
                </View>
                <Rule />
              </Fragment>
            ))}
          </Section>
        ) : null}
        <Text variant="caption" tone="muted">
          {[d.banner, pendingTotal > 0 ? d.pendingNote(formatCents(pendingTotal)) : null, d.splitNote, d.transferNote]
            .filter(Boolean)
            .join(' ')}
        </Text>
        <Button
          label={d.back}
          variant="ghost"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/bienvenida'))}
        />
      </Columns>
    </Screen>
  );
}

const styles = StyleSheet.create({
  circle: { marginHorizontal: -space.sm, alignItems: 'center' },
  end: { gap: space.xs },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 68, paddingVertical: space.sm },
  flex: { flex: 1, gap: 2 },
});
