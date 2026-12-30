import { Fragment, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Rule, Text } from '@/components/ui';
import { needsMyDecision, netOf } from '@/features/expenses/rules';
import type { Ledger } from '@/features/expenses/hooks';
import { type Entry, firstEntries, statement } from '@/features/ledger/standing';
import { t } from '@/i18n';
import { useMoney } from '@/lib/discreet';
import { space, touchTarget, useTheme } from '@/theme';

import { Line, Pill, Segment } from './parts';
import { dayWords, monthHead } from './words';

const FIRST = 8;
const STEP = 30;

/**
 * Los gastos y pagos por meses, lo último primero. Cada fila dice qué le hace a tu saldo; en «Me afectan» solo está
 * lo tuyo y las sumas de los meses dan justo lo que pone arriba.
 */
export function Statement({
  title,
  groupId,
  ledger,
  me,
  currency,
  today,
  nameOf,
  mine,
  onMine,
  onAll,
}: {
  /** Lo que lleva el grupo, en una frase. */
  title: string;
  groupId: string;
  ledger: Ledger;
  /** Null: mira el grupo sin participar, así que nada le afecta. */
  me: string | null;
  currency: string;
  today: string;
  nameOf: (id: string) => string;
  mine: boolean;
  onMine: (on: boolean) => void;
  onAll: () => void;
}) {
  const show = useMoney();
  const { colors } = useTheme();
  const [shown, setShown] = useState(FIRST);
  const w = t.home.entries;
  const money = (v: number) => show(v, currency);
  const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${money(Math.abs(v))}`;
  const months = statement(ledger.expenses, ledger.settlements, me, mine);
  const total = months.reduce((a, m) => a + m.entries.length, 0);
  const moved = months.reduce((a, m) => a + m.moved, 0);
  const net = netOf(ledger.balances, me);

  const effect = (x: Entry) =>
    x.impact === null
      ? w.notYours
      : x.impact > 0
        ? w.adds(money(x.impact))
        : x.impact < 0
          ? w.takes(money(-x.impact))
          : w.same;

  const row = (x: Entry) => {
    if (x.kind === 'payment') {
      const { from_member: from, to_member: to, amount_cents } = x.payment;
      const b = t.expenses.balances;
      const what =
        from === me
          ? b.explainPaidTo(nameOf(to))
          : to === me
            ? b.explainPaidBy(nameOf(from))
            : w.paid(nameOf(from), nameOf(to));
      const detail = `${dayWords(x.date, today)} · ${w.payment}`;
      return (
        <Line
          title={what}
          detail={detail}
          amount={mine ? signed(x.impact ?? 0) : money(amount_cents)}
          side={mine || !me ? null : <Effect text={effect(x)} />}
          label={[what, money(amount_cents), detail, me ? effect(x) : null].filter(Boolean).join(', ')}
          onPress={() => router.push({ pathname: '/grupos/[id]/saldos', params: { id: groupId } })}
        />
      );
    }
    const e = x.expense;
    const payer = e.payers[0]?.member_id;
    const by =
      payer && payer === me
        ? t.expenses.list.paidByYou.toLowerCase()
        : t.expenses.list.paidBy(nameOf(payer ?? '')).replace(/^./, (c) => c.toLowerCase());
    const counts = e.status === 'accepted';
    const decide = e.status === 'pending' && needsMyDecision(e, me);
    const status = t.home.status[decide ? 'mine' : e.status];
    const whole = show(e.amount_cents, e.currency);
    const detail = [dayWords(x.date, today), by, mine && counts ? w.of(whole) : null].filter(Boolean).join(' · ');
    return (
      <Line
        title={e.description}
        detail={detail}
        amount={mine && counts ? signed(x.impact ?? 0) : whole}
        side={counts ? mine || !me ? null : <Effect text={effect(x)} /> : <Pill label={status} strong={decide} />}
        struck={e.status === 'rejected'}
        label={[e.description, whole, detail, counts ? (me ? effect(x) : status) : status].join(', ')}
        onPress={() =>
          router.push({ pathname: '/grupos/[id]/gasto/[expenseId]', params: { id: groupId, expenseId: e.id } })
        }
      />
    );
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text variant="heading" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
        <Pressable accessibilityRole="link" onPress={onAll} style={styles.all}>
          <Text variant="caption" style={styles.link}>
            {t.home.seeAll}
          </Text>
        </Pressable>
      </View>
      {me ? (
        <Segment
          label={w.which}
          options={[
            { value: 'all', label: w.all },
            { value: 'mine', label: w.mine },
          ]}
          value={mine ? 'mine' : 'all'}
          onChange={(v) => {
            onMine(v === 'mine');
            setShown(FIRST);
          }}
        />
      ) : null}
      {mine && total ? (
        <Text tone="muted">{moved === net ? w.sum(signed(net)) : t.expenses.balances.explainPartial}</Text>
      ) : null}
      {mine && !total ? <Text tone="muted">{w.noneMine}</Text> : null}
      {firstEntries(months, shown).map((m) => (
        <View key={m.month}>
          <View style={[styles.month, { borderBottomColor: colors.text }]}>
            <Text variant="label" accessibilityRole="header" style={styles.flex}>
              {monthHead(m.month, today)}
            </Text>
            <Text variant="amount">{mine ? signed(m.moved) : money(m.spent)}</Text>
          </View>
          {m.entries.map((x) => (
            <Fragment key={x.id}>
              {row(x)}
              <Rule />
            </Fragment>
          ))}
        </View>
      ))}
      {total > shown ? <Button label={w.more} variant="ghost" onPress={() => setShown(shown + STEP)} /> : null}
    </View>
  );
}

function Effect({ text }: { text: string }) {
  return (
    <Text variant="caption" tone="muted" style={styles.effect}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1, minWidth: 0 },
  all: { minHeight: touchTarget, justifyContent: 'center', paddingLeft: space.md },
  link: { textDecorationLine: 'underline' },
  month: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingBottom: space.sm, borderBottomWidth: 1 },
  effect: { fontVariant: ['tabular-nums'], textAlign: 'right' },
});
