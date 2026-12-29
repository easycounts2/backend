import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { BrandIcon } from '@/components/BrandIcon';
import { LoadState } from '@/components/LoadState';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Button, Columns, Notice, Rule, Screen, SkeletonList, Text } from '@/components/ui';
import { decideExpense, expenseErrorMessage } from '@/features/expenses/api';
import { acceptAll, awaitingMe, myShare } from '@/features/expenses/bulk';
import { useLedger } from '@/features/expenses/hooks';
import { isoDate, netOf } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { activeMembers, myMember } from '@/features/groups/rules';
import { addedBy, shiftMonth } from '@/features/home/month';
import { ExpenseLine, MonthNav, Segment } from '@/features/home/parts';
import { templateOf } from '@/features/home/template';
import { monthHead, monthName, myTransfers } from '@/features/home/words';
import { monthOf } from '@/features/planning/rules';
import { t } from '@/i18n';
import { analytics, track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { useMoney } from '@/lib/discreet';
import { radius, space, useTheme } from '@/theme';

/** Con historiales largos, la lista crece por tramos: pintar miles de filas de golpe congela el móvil. */
const STEP = 60;

/**
 * Los gastos de un mes (o todos, si el grupo no va por meses), según quién los apuntó y en qué punto está cada
 * uno. Aceptar todos acepta justo los que se ven, cada uno con la versión que se ha visto.
 */
export default function GroupExpenses() {
  const { id, mes } = useLocalSearchParams<{ id: string; mes?: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { data: group, loading, error, reload, offlineSince } = useGroup(id);
  const ledger = useLedger(id, { glance: true });
  const { colors, scheme } = useTheme();
  const show = useMoney();
  const big = useWindowDimensions().width < 360 ? 'title' : 'display';
  const today = isoDate();
  const current = monthOf(today);
  const [month, setMonth] = useState(() => (/^\d{4}-\d{2}-01$/.test(mes ?? '') && mes! < current ? mes! : current));
  const [picked, setPicked] = useState<'others' | 'mine' | null>(null);
  const [shown, setShown] = useState(STEP);
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  if (!group) return <LoadState loading={loading} error={error} onRetry={() => void reload()} />;

  const l = t.home.list;
  const me = myMember(group, userId);
  const template = templateOf(group.kind);
  const byMonth = template.period === 'month';
  const scope = { month: byMonth ? month : null, current, userId, me: me?.id };
  const theirs = addedBy(ledger.data.expenses, 'others', scope);
  const yours = addedBy(ledger.data.expenses, 'mine', scope);
  // Si los demás no han apuntado nada, se abre por los tuyos en vez de por una lista vacía.
  const who = picked ?? (theirs.length || !yours.length ? 'others' : 'mine');
  const list = who === 'mine' ? yours : theirs;
  const others = activeMembers(group).filter((m) => m.id !== me?.id && m.role !== 'observer');
  const only = others.length === 1 ? others[0].display_name : null;
  const visible = list.slice(0, shown);
  const waiting = group.archived_at ? [] : awaitingMe(visible, me?.id);
  const net = netOf(ledger.data.balances, me?.id);
  const pays = myTransfers(ledger.data.balances, me?.id);
  const single = pays.length === 1 ? pays[0] : null;
  const nameOf = (memberId: string) => group.members.find((m) => m.id === memberId)?.display_name ?? '?';
  const money = (cents: number) => show(cents, group.currency);
  const listed = list.filter((e) => e.status !== 'rejected').reduce((sum, e) => sum + e.amount_cents, 0);
  // Entre dos casas se dice el saldo, no quién le pasa a quién.
  const named = single && group.kind !== 'coparentalidad' ? single : null;
  const balanceLabel =
    net > 0 ? (named ? l.theyPay(nameOf(named.from)) : l.inFavor) : named ? l.youPay(nameOf(named.to)) : l.toPay;
  const r = t.expenses.review;

  async function accept() {
    if (progress || !waiting.length) return;
    setNotice(null);
    setProgress({ done: 0, of: waiting.length });
    const result = await acceptAll(
      waiting,
      (e) => decideExpense(e, true),
      (done) => setProgress({ done, of: waiting.length }),
    );
    if (result.accepted.length) {
      analytics
        .isFirst('expense_decided')
        .then((first) => track('expense_decided', { decision: 'accepted', first }))
        .catch(() => undefined);
    }
    await ledger.reload();
    setProgress(null);
    const left = waiting.length - result.accepted.length;
    setNotice(
      left
        ? {
            message: r.partial(result.accepted.length, left, expenseErrorMessage(result.failed[0]?.error)),
            tone: 'danger',
          }
        : { message: r.done(result.accepted.length), tone: 'info' },
    );
  }

  const review = () => router.push({ pathname: '/grupos/[id]/revisar', params: { id } });
  const title = byMonth ? l.title(monthName(month)) : l.titleAll;
  const move = (by: number) => () => {
    setMonth(shiftMonth(month, by));
    setShown(STEP);
    setNotice(null);
  };
  return (
    <Screen wide title={title}>
      <Stack.Screen options={{ title }} />
      <Columns
        lead={
          <>
            <OfflineNotice since={ledger.offlineSince ?? offlineSince} />
            <View style={styles.words}>
              <Text variant={big} accessibilityRole="header">
                {title}
              </Text>
              <Text tone="muted">{template.acceptAll ? l.intro : l.introCalm}</Text>
            </View>
            {byMonth ? (
              <MonthNav
                label={monthHead(month, today)}
                onPrev={move(-1)}
                onNext={month < current ? move(1) : undefined}
              />
            ) : null}
            <Segment
              label={l.who}
              options={[
                { value: 'others', label: only ? l.of(only) : l.ofOthers },
                { value: 'mine', label: l.yours },
              ]}
              value={who}
              onChange={(v) => {
                setPicked(v);
                setShown(STEP);
              }}
            />
          </>
        }>
        <View style={styles.list}>
          <View accessibilityLiveRegion="polite" style={notice ? undefined : styles.quiet}>
            {notice ? <Notice {...notice} /> : null}
          </View>
          <Notice message={ledger.error} />
          {ledger.error ? <Button label={t.common.retry} variant="ghost" onPress={() => void ledger.reload()} /> : null}
          {ledger.loading && !ledger.data.expenses.length ? <SkeletonList rows={4} /> : null}
          {list.length ? (
            <View>
              <View style={[styles.head, { borderBottomColor: colors.text }]}>
                <Text variant="label" accessibilityRole="header" style={styles.flex}>
                  {`${who === 'mine' ? l.addedByYou : only ? l.addedBy(only) : l.addedByOthers}${list.length > STEP ? ` · ${list.length}` : ''}`}
                </Text>
                <Text variant="amount">{money(listed)}</Text>
              </View>
              {visible.map((e) => (
                <View key={e.id}>
                  <ExpenseLine
                    expense={e}
                    me={me?.id}
                    lead={
                      <View
                        style={[
                          styles.receipt,
                          { backgroundColor: e.receipt_path ? colors.primarySoft : 'transparent' },
                        ]}>
                        <BrandIcon name="camara" size={20} color={e.receipt_path ? colors.primary : colors.textMuted} />
                      </View>
                    }
                    detail={`${e.receipt_path ? l.receipt : l.noReceipt} · ${l.share(money(myShare(e, me?.id)))}`}
                    onPress={() =>
                      router.push({
                        pathname: '/grupos/[id]/gasto/[expenseId]',
                        params: { id: group.id, expenseId: e.id },
                      })
                    }
                  />
                  <Rule />
                </View>
              ))}
            </View>
          ) : ledger.loading || ledger.error ? null : (
            <Text tone="muted">{l.none}</Text>
          )}
          {list.length > shown ? (
            <Button label={t.expenses.list.seeMore} variant="ghost" onPress={() => setShown(shown + STEP)} />
          ) : null}
          {waiting.length && who === 'others' ? (
            template.acceptAll ? (
              <View style={styles.accept}>
                <Button
                  label={progress ? r.working(progress.done, progress.of) : l.accept(waiting.length)}
                  disabled={Boolean(progress)}
                  onPress={() => void accept()}
                />
                {waiting.length > 1 && !progress ? (
                  <Button label={t.expenses.list.review(waiting.length)} variant="ghost" onPress={review} />
                ) : null}
              </View>
            ) : (
              <Button label={l.oneByOne(waiting.length)} onPress={review} />
            )
          ) : null}
          {net ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${balanceLabel} ${money(Math.abs(net))}`}
              onPress={() => router.push({ pathname: '/grupos/[id]/saldos', params: { id: group.id } })}
              style={({ pressed }) => [
                styles.balance,
                {
                  backgroundColor: colors.surface,
                  borderColor: scheme === 'light' ? colors.surface : colors.border,
                  opacity: pressed ? 0.6 : 1,
                },
              ]}>
              <Text variant="bodyStrong" style={styles.flex}>
                {balanceLabel}
              </Text>
              <Text variant="heading">{money(Math.abs(net))}</Text>
            </Pressable>
          ) : null}
          {ledger.data.expenses.length ? (
            <Button
              label={t.expenses.list.find}
              variant="ghost"
              onPress={() => router.push({ pathname: '/grupos/[id]/buscar', params: { id: group.id } })}
            />
          ) : null}
        </View>
      </Columns>
    </Screen>
  );
}

const styles = StyleSheet.create({
  words: { gap: space.sm },
  list: { gap: space.lg },
  accept: { gap: space.xs },
  // Vacío, el aviso no deja hueco.
  quiet: { marginBottom: -space.lg },
  flex: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingBottom: space.sm, borderBottomWidth: 1 },
  receipt: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  balance: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1,
    borderRadius: radius.panel,
    padding: space.xl,
  },
});
