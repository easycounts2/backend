import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CategoryIcon } from '@/components/CategoryIcon';
import { EmptyState } from '@/components/EmptyState';
import { ExpenseRow } from '@/components/ExpenseRow';
import { Card, MotionItem, Notice, SkeletonList, Text } from '@/components/ui';
import { expenseErrorMessage, type InboxItem, listInbox } from '@/features/expenses/api';
import { formatDateEs } from '@/features/expenses/rules';
import type { Expense } from '@/features/expenses/types';
import { listGroups } from '@/features/groups/api';
import { myMember } from '@/features/groups/rules';
import type { Group } from '@/features/groups/types';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { radius, space, touchTarget, useTheme } from '@/theme';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { useMoney } from '@/lib/discreet';

/** Actividad: lo que te toca decidir en todos tus grupos y lo último que se ha apuntado. */
export default function Activity() {
  const money = useMoney();
  const { session } = useAuth();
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
      setRecent(inbox.recent);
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
  const memberName = new Map(groups.flatMap((g) => g.members.map((m) => [m.id, m.display_name] as const)));
  const empty = !loading && toDecide.length === 0 && recent.length === 0;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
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
        <Text variant="title" accessibilityRole="header">
          {a.title}
        </Text>
        <Notice message={error} />
        {loading && !toDecide.length && !recent.length ? <SkeletonList rows={2} /> : null}
        {empty ? <EmptyState title={a.emptyTitle} body={a.emptyBody} /> : null}

        {toDecide.length > 0 ? (
          <>
            <Text variant="label" tone="muted">
              {a.toDecide(toDecide.length)}
            </Text>
            <Card style={styles.gap}>
              {toDecide.map((item) => (
                <MotionItem key={`${item.kind}-${item.id}`}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${item.description}, ${money(item.amountCents, item.currency)}, ${item.groupName}`}
                    onPress={() =>
                      item.kind === 'expense'
                        ? router.push({
                            pathname: '/grupos/[id]/gasto/[expenseId]',
                            params: { id: item.groupId, expenseId: item.id },
                          })
                        : router.push({ pathname: '/grupos/[id]/preaprobaciones', params: { id: item.groupId } })
                    }
                    style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
                    <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}>
                      <CategoryIcon name={item.category} color={colors.primary} />
                    </View>
                    <View style={styles.flex}>
                      <Text variant="bodyStrong" numberOfLines={1}>
                        {item.description}
                      </Text>
                      <Text variant="caption" tone="primary" numberOfLines={1}>
                        {[
                          item.kind === 'expense' ? a.expenseToAccept : a.preapprovalToDecide,
                          item.groupName,
                          formatDateEs(item.date),
                        ].join(' · ')}
                      </Text>
                    </View>
                    <Text variant="amount">{money(item.amountCents, item.currency)}</Text>
                  </Pressable>
                </MotionItem>
              ))}
            </Card>
          </>
        ) : null}

        {recent.length > 0 ? (
          <>
            <Text variant="label" tone="muted">
              {a.recent}
            </Text>
            <Card style={styles.gap}>
              {recent.map((e) => (
                <View key={e.id}>
                  <ExpenseRow
                    expense={e}
                    payerName={memberName.get(e.payers[0]?.member_id ?? '') ?? '?'}
                    needsMe={toDecide.some((x) => x.kind === 'expense' && x.id === e.id)}
                    onPress={() =>
                      router.push({
                        pathname: '/grupos/[id]/gasto/[expenseId]',
                        params: { id: e.group_id, expenseId: e.id },
                      })
                    }
                  />
                  <Text variant="caption" tone="muted" style={styles.groupTag}>
                    {groupName.get(e.group_id)}
                  </Text>
                </View>
              ))}
            </Card>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space.xl, gap: space.lg, width: '100%', maxWidth: 560, alignSelf: 'center' },
  gap: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touchTarget + 8 },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  groupTag: { marginLeft: 52 },
});
