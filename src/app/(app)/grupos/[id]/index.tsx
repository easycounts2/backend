import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ExpenseRow } from '@/components/ExpenseRow';
import { OutboxBanner } from '@/features/expenses/OutboxBanner';
import {
  AnimatedAmount,
  Avatar,
  Button,
  Card,
  ListRow,
  Notice,
  Screen,
  SkeletonList,
  Spinner,
  Text,
  TextField,
} from '@/components/ui';
import { formatCents } from '@/domain';
import { groupCircleState, SplitCircle } from '@/components/brand';
import { useDiscreet, VEILED } from '@/lib/discreet';
import { useLedger } from '@/features/expenses/hooks';
import { needsMyDecision, netOf } from '@/features/expenses/rules';
import { addMemberWithoutAccount, groupErrorMessage } from '@/features/groups/api';
import { useGroup } from '@/features/groups/hooks';
import { roleLabel } from '@/features/groups/kinds';
import { activeMembers, canWrite, isAdminRole, myMember, sortMembers } from '@/features/groups/rules';
import type { Member } from '@/features/groups/types';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';
import { OfflineNotice } from '@/components/OfflineNotice';

function memberHint(m: Member, me: Member | null) {
  return [m.id === me?.id ? t.groups.you : null, roleLabel(m.role), m.user_id ? null : t.groups.noAccount]
    .filter(Boolean)
    .join(' · ');
}

export default function GroupDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { data: group, loading, error, reload, offlineSince } = useGroup(id);
  const ledger = useLedger(id);
  const discreet = useDiscreet();
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (loading && !group) {
    return (
      <Screen>
        <Spinner accessibilityLabel={t.common.loading} />
      </Screen>
    );
  }
  if (!group) {
    return (
      <Screen>
        <Notice message={error ?? t.groups.detail.notFound} />
        <Button label={t.common.back} variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const me = myMember(group, userId);
  const archived = Boolean(group.archived_at);
  const admin = isAdminRole(me?.role) && !archived;
  const writer = canWrite(me?.role) && !archived;
  const members = sortMembers(activeMembers(group));
  const names = new Map(group.members.map((m) => [m.id, m.display_name]));
  const myNet = netOf(ledger.data.balances, me?.id);
  const circle = groupCircleState(ledger.data.balances, ledger.data.expenses);
  const pendingPre = ledger.data.preapprovals.filter((p) => p.status === 'pending').length;
  // Primero lo que te toca revisar; después, por fecha.
  const sortedExpenses = [...ledger.data.expenses].sort(
    (a, b) => Number(needsMyDecision(b, me?.id)) - Number(needsMyDecision(a, me?.id)),
  );

  async function add() {
    if (!newName.trim()) return;
    setAdding(true);
    setNotice(null);
    try {
      await addMemberWithoutAccount(group!.id, newName.trim());
      setNewName('');
      await Promise.all([reload(), ledger.reload()]);
    } catch (e) {
      setNotice(groupErrorMessage(e));
    } finally {
      setAdding(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: group.name }} />
      <OfflineNotice since={ledger.offlineSince ?? offlineSince} />
      <View style={styles.header}>
        <Text variant="title" accessibilityRole="header">
          {group.name}
        </Text>
        <Text tone="muted">
          {[t.groups.kinds[group.kind], group.currency, group.requires_approval ? t.groups.detail.approvalOn : null]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>

      {archived ? <Notice tone="info" message={t.groups.detail.archivedNotice} /> : null}
      {me?.role === 'observer' ? <Notice tone="info" message={t.groups.detail.readOnly} /> : null}
      <Notice message={notice ?? error} />

      {admin ? (
        <Button
          label={t.groups.detail.invite}
          onPress={() => router.push({ pathname: '/grupos/[id]/invitar', params: { id: group.id } })}
        />
      ) : null}

      <Card style={styles.add}>
        <View style={styles.member}>
          <Text variant="label" tone="muted" style={styles.flex}>
            {t.expenses.balances.you}
          </Text>
          {/* Estado del grupo: separado si hay pendientes, desalineado si falta liquidar, logo si al día. */}
          <Pressable accessibilityRole="button" onPress={discreet.toggle} hitSlop={12} style={styles.veil}>
            <Text variant="caption" tone="primary">
              {discreet.hidden ? t.design.discreetOn : t.design.discreetOff}
            </Text>
          </Pressable>
          {/* Con el velo puesto, el círculo se cierra: no deja adivinar el estado del grupo. */}
          <SplitCircle
            size={28}
            apart={discreet.hidden ? 0 : circle.apart}
            shift={discreet.hidden ? 0 : circle.shift}
            label={circle.square && circle.pending === 0 ? t.design.groupSquare : t.design.groupOpen(circle.pending)}
          />
        </View>
        <View style={styles.member}>
          <Text variant="heading" style={styles.flex}>
            {myNet > 0
              ? t.expenses.balances.youAreOwed(discreet.hidden ? VEILED : formatCents(myNet, group.currency))
              : myNet < 0
                ? t.expenses.balances.youOwe(discreet.hidden ? VEILED : formatCents(-myNet, group.currency))
                : t.expenses.balances.even}
          </Text>
          <AnimatedAmount cents={myNet} currency={group.currency} signed variant="title" />
        </View>
        <ListRow
          label={t.expenses.balances.seeDetail}
          onPress={() => router.push({ pathname: '/grupos/[id]/saldos', params: { id: group.id } })}
        />
      </Card>

      {writer ? (
        <View style={styles.actions}>
          <Button
            label={t.expenses.list.add}
            style={styles.flex}
            onPress={() => router.push({ pathname: '/grupos/[id]/gasto/nuevo', params: { id: group.id } })}
          />
          <Button
            label={t.expenses.balances.settle}
            variant="secondary"
            style={styles.flex}
            onPress={() => router.push({ pathname: '/grupos/[id]/liquidar', params: { id: group.id } })}
          />
        </View>
      ) : null}

      {group.requires_approval ? (
        <Card>
          <ListRow
            label={t.expenses.preapprovals.title}
            hint={pendingPre > 0 ? t.expenses.preapprovals.status.pending + ` · ${pendingPre}` : undefined}
            onPress={() => router.push({ pathname: '/grupos/[id]/preaprobaciones', params: { id: group.id } })}
          />
        </Card>
      ) : null}

      <Card>
        <ListRow
          label={t.expenses.recurring.title}
          onPress={() => router.push({ pathname: '/grupos/[id]/recurrentes', params: { id: group.id } })}
        />
      </Card>

      <Text variant="label" tone="muted">
        {t.expenses.list.title} · {ledger.data.expenses.length}
      </Text>
      <Notice message={ledger.error} />
      <OutboxBanner groupId={group.id} />
      <Card style={styles.add}>
        {ledger.loading && ledger.data.expenses.length === 0 ? (
          <SkeletonList rows={3} />
        ) : ledger.data.expenses.length === 0 ? (
          <Text tone="muted">{t.expenses.list.empty}</Text>
        ) : (
          sortedExpenses.map((e) => (
            <ExpenseRow
              key={e.id}
              expense={e}
              payerName={names.get(e.payers[0]?.member_id ?? '') ?? '?'}
              needsMe={needsMyDecision(e, me?.id)}
              onPress={() =>
                router.push({ pathname: '/grupos/[id]/gasto/[expenseId]', params: { id: group.id, expenseId: e.id } })
              }
            />
          ))
        )}
      </Card>

      <Text variant="label" tone="muted">
        {t.groups.detail.members} · {members.length}
      </Text>
      <Card>
        {members.map((m) => (
          <View key={m.id} style={styles.member}>
            <Avatar name={m.display_name} size={36} />
            <View style={styles.flex}>
              <ListRow
                label={m.display_name}
                hint={memberHint(m, me)}
                onPress={
                  writer
                    ? () =>
                        router.push({
                          pathname: '/grupos/[id]/miembro/[memberId]',
                          params: { id: group.id, memberId: m.id },
                        })
                    : undefined
                }
              />
            </View>
          </View>
        ))}
      </Card>

      {writer ? (
        <Card style={styles.add}>
          <TextField
            label={t.groups.detail.addWithoutAccount}
            hint={t.groups.detail.addWithoutAccountHint}
            placeholder={t.groups.detail.addPlaceholder}
            value={newName}
            onChangeText={setNewName}
            maxLength={60}
            onSubmitEditing={add}
            returnKeyType="done"
          />
          <Button
            label={t.groups.detail.add}
            variant="secondary"
            loading={adding}
            disabled={!newName.trim()}
            onPress={add}
          />
        </Card>
      ) : null}

      {me ? (
        <Card>
          <ListRow
            label={t.groups.detail.settings}
            onPress={() => router.push({ pathname: '/grupos/[id]/ajustes', params: { id: group.id } })}
          />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  veil: { minHeight: 44, justifyContent: 'center' },
  header: { gap: space.xs },
  member: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  add: { gap: space.md },
  actions: { flexDirection: 'row', gap: space.md },
});
