import { router } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Mark } from '@/components/brand';
import { EmptyState } from '@/components/EmptyState';
import { ExpenseRow } from '@/components/ExpenseRow';
import { DOOR_SPACE, MovementsDoor } from '@/components/MovementsDoor';
import { ListRow, MotionItem, Notice, Rule, Section, SkeletonList, Text } from '@/components/ui';
import { SHOW_MOVEMENTS } from '@/features/bank/available';
import { expenseErrorMessage, type InboxItem, listInbox } from '@/features/expenses/api';
import { lastGroup, openExpense, proposeGroup, writableGroups } from '@/features/expenses/entry';
import { rememberExpenses } from '@/features/expenses/hooks';
import { formatDateEs, isoDate } from '@/features/expenses/rules';
import type { Expense } from '@/features/expenses/types';
import { listGroups } from '@/features/groups/api';
import { myMember } from '@/features/groups/rules';
import type { Group } from '@/features/groups/types';
import { monthLabel } from '@/features/planning/format';
import { monthReady } from '@/features/stats/year';
import { setAttention } from '@/features/ledger/attention';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { fonts, space, useTheme } from '@/theme';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { useMoney } from '@/lib/discreet';

/** Actividad: lo que te toca decidir en todos tus grupos y lo último que se ha apuntado. */
export default function Activity() {
  const money = useMoney();
  const { session, isGuest } = useAuth();
  const userId = session?.user.id ?? null;
  const { colors } = useTheme();
  const [groups, setGroups] = useState<Group[]>([]);
  const [toDecide, setToDecide] = useState<InboxItem[]>([]);
  const [recent, setRecent] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const gs = await listGroups();
      setGroups(gs);
      const inbox = await listInbox(
        gs
          .filter((g) => !g.archived_at)
          .map((g) => ({ id: g.id, name: g.name, currency: g.currency, myMemberId: myMember(g, userId)?.id ?? null })),
      );
      setToDecide(inbox.toDecide);
      setAttention(
        'expenses',
        inbox.toDecide.some((x) => x.kind === 'expense'),
      );
      setAttention(
        'other',
        inbox.toDecide.some((x) => x.kind !== 'expense'),
      );
      setRecent(inbox.recent);
      rememberExpenses(inbox.recent);
    } catch (e) {
      setError(expenseErrorMessage(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useFocusLoad(load);

  const a = t.activity;
  const groupName = new Map(groups.map((g) => [g.id, g.name]));
  const mine = new Set(groups.map((g) => myMember(g, userId)?.id).filter(Boolean));
  const memberName = new Map(groups.flatMap((g) => g.members.map((m) => [m.id, m.display_name] as const)));
  const titleOf = (item: InboxItem) =>
    item.kind === 'payment' ? a.paymentFrom(memberName.get(item.fromMember ?? '') ?? '') : item.description;
  const writable = writableGroups(groups, userId, isGuest);
  // Vacío de verdad: ningún grupo tiene gastos. Se ofrece lo que falta, no seguir por seguir.
  const start = writable.length
    ? {
        label: t.expenses.list.add,
        onPress: () =>
          void (userId ? lastGroup.get(userId) : Promise.resolve(null)).then((last) =>
            openExpense(proposeGroup(writable, last)!.id, 'activity'),
          ),
      }
    : groups.length || isGuest
      ? undefined
      : { label: t.groups.create, onPress: () => router.push('/grupos/nuevo') };
  const ready = monthReady(recent, isoDate());
  const empty = !loading && !error && toDecide.length === 0 && recent.length === 0;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={[styles.content, SHOW_MOVEMENTS && styles.clear]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
            tintColor={colors.primary}
          />
        }>
        <View style={styles.head}>
          <Text variant="display" accessibilityRole="header" style={styles.flex}>
            {toDecide.length ? a.toDecide(toDecide.length) : a.title}
          </Text>
          {/* Abierto mientras algo te espera; entero cuando no. */}
          <Mark size={76} apart={toDecide.length ? 0.8 : 0} />
        </View>
        <Notice message={error} />
        {loading && !toDecide.length && !recent.length ? <SkeletonList rows={2} /> : null}
        {empty ? <EmptyState title={a.emptyTitle} body={a.emptyBody} action={start} /> : null}

        {toDecide.length > 0 ? (
          <View>
            {toDecide.map((item) => (
              <MotionItem key={`${item.kind}-${item.id}`}>
                <Rule />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${titleOf(item)}, ${money(item.amountCents, item.currency)}, ${item.groupName}`}
                  onPress={() =>
                    item.kind === 'expense'
                      ? router.push({
                          pathname: '/grupos/[id]/gasto/[expenseId]',
                          params: { id: item.groupId, expenseId: item.id },
                        })
                      : item.kind === 'payment'
                        ? router.push({ pathname: '/grupos/[id]/saldos', params: { id: item.groupId } })
                        : router.push({ pathname: '/grupos/[id]/preaprobaciones', params: { id: item.groupId } })
                  }
                  style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
                  <View style={styles.flex}>
                    <Text style={styles.big} numberOfLines={1}>
                      {titleOf(item)}
                    </Text>
                    <Text tone="muted" numberOfLines={1}>
                      {[
                        item.kind === 'expense'
                          ? item.groupName
                          : `${item.kind === 'payment' ? a.paymentToConfirm : a.preapprovalToDecide} · ${item.groupName}`,
                        formatDateEs(item.date),
                      ].join(' · ')}
                    </Text>
                  </View>
                  <Text style={[styles.big, styles.figure]}>{money(item.amountCents, item.currency)}</Text>
                </Pressable>
              </MotionItem>
            ))}
            <Rule />
          </View>
        ) : null}

        {ready ? (
          <Section label={monthLabel(ready.month)}>
            {ready.groupIds.map((id) => (
              <Fragment key={id}>
                <ListRow
                  icon="informe"
                  label={a.monthReady(groupName.get(id) ?? '')}
                  onPress={() =>
                    router.push({ pathname: '/grupos/[id]/estadisticas', params: { id, mes: ready.month } })
                  }
                />
                <Rule />
              </Fragment>
            ))}
          </Section>
        ) : null}

        {recent.length > 0 ? (
          <Section label={a.recent}>
            {recent.map((e) => (
              <Fragment key={e.id}>
                <ExpenseRow
                  expense={e}
                  payerName={memberName.get(e.payers[0]?.member_id ?? '') ?? '?'}
                  paidByMe={mine.has(e.payers[0]?.member_id)}
                  needsMe={toDecide.some((x) => x.kind === 'expense' && x.id === e.id)}
                  place={groupName.get(e.group_id)}
                  onPress={() =>
                    router.push({
                      pathname: '/grupos/[id]/gasto/[expenseId]',
                      params: { id: e.group_id, expenseId: e.id },
                    })
                  }
                />
                <Rule />
              </Fragment>
            ))}
          </Section>
        ) : null}
      </ScrollView>
      {SHOW_MOVEMENTS ? <MovementsDoor /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space.xl, gap: space.xl, width: '100%', maxWidth: 560, alignSelf: 'center' },
  // Lo último de la lista se puede subir por encima del botón que flota.
  clear: { paddingBottom: DOOR_SPACE + space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 88, paddingVertical: space.md },
  flex: { flex: 1, gap: 2 },
  big: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.6 },
  figure: { fontVariant: ['tabular-nums'] },
});
