import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/components/CategoryIcon';
import { Amount, Button, Card, Notice, Screen, Spinner, Text, TextField } from '@/components/ui';
import { formatCents } from '@/domain';
import { decideExpense, deleteExpense, expenseErrorMessage, receiptUrl, uploadReceipt } from '@/features/expenses/api';
import { categoryLabel } from '@/features/expenses/categories';
import { useExpense } from '@/features/expenses/hooks';
import { canManageExpense, formatDateEs, needsMyDecision } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { canWrite, myMember } from '@/features/groups/rules';
import { t } from '@/i18n';
import { analytics, track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { radius, space, useTheme } from '@/theme';

export default function ExpenseDetail() {
  const { id, expenseId } = useLocalSearchParams<{ id: string; expenseId: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { colors } = useTheme();
  const { data: group } = useGroup(id);
  const { data: expense, loading, error, reload } = useExpense(expenseId);
  const [mode, setMode] = useState<'idle' | 'reject' | 'delete'>('idle');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  if (loading && !expense) {
    return (
      <Screen>
        <Spinner accessibilityLabel={t.common.loading} />
      </Screen>
    );
  }
  if (!expense || !group) {
    return (
      <Screen>
        <Notice message={error ?? notice?.message ?? t.groups.detail.notFound} />
        <Button label={t.common.back} variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const d = t.expenses.detail;
  const me = myMember(group, userId);
  const names = new Map(group.members.map((m) => [m.id, m.display_name]));
  const name = (mid: string) => names.get(mid) ?? '?';
  const creator = group.members.find((m) => m.user_id === expense.created_by)?.display_name ?? '—';
  const mine = needsMyDecision(expense, me?.id) && !group.archived_at;
  const writer = canWrite(me?.role) && !group.archived_at;
  const r = t.expenses.receipt;

  async function pickReceipt() {
    setNotice(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setNotice({ message: r.permission, tone: 'danger' });
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    await act(async () => {
      const body = await (await fetch(asset.uri)).arrayBuffer();
      await uploadReceipt({
        groupId: group!.id,
        expenseId: expense!.id,
        name: Crypto.randomUUID(),
        body,
        mime: asset.mimeType ?? 'image/jpeg',
      });
    }, r.added);
  }

  async function openReceipt(path: string) {
    try {
      await Linking.openURL(await receiptUrl(path));
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
    }
  }

  const manage = canManageExpense(expense, userId, me?.role) && !group.archived_at;

  function decided(decision: 'accepted' | 'rejected') {
    analytics
      .isFirst('expense_decided')
      .then((first) => track('expense_decided', { decision, first }))
      .catch(() => undefined);
  }

  async function act(fn: () => Promise<unknown>, ok: string, after?: () => void) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setMode('idle');
      setReason('');
      setNotice({ message: ok, tone: 'info' });
      if (after) after();
      else await reload();
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: d.title }} />
      <View style={styles.header}>
        <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
          <CategoryIcon name={expense.category} color={colors.primary} size={26} />
        </View>
        <View style={styles.flex}>
          <Text variant="heading" accessibilityRole="header">
            {expense.description}
          </Text>
          <Text tone="muted">{[categoryLabel(expense.category), formatDateEs(expense.spent_at)].join(' · ')}</Text>
        </View>
        <Text variant="title">{formatCents(expense.amount_cents, expense.currency)}</Text>
      </View>

      <Text variant="bodyStrong" tone={expense.status === 'rejected' ? 'danger' : 'primary'}>
        {t.expenses.status[expense.status]}
        {expense.is_extraordinary ? ` · ${t.expenses.list.extraordinary}` : ''}
      </Text>
      {expense.status === 'pending' ? <Notice tone="info" message={d.notCounting} /> : null}
      {expense.status === 'rejected' ? <Notice message={d.rejectedNotice} /> : null}
      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}

      {mine && mode === 'idle' ? (
        <View style={styles.actions}>
          <Button
            label={d.accept}
            loading={busy}
            style={styles.flex}
            onPress={() => act(() => decideExpense(expense.id, true).then(() => decided('accepted')), d.accepted)}
          />
          <Button label={d.reject} variant="secondary" style={styles.flex} onPress={() => setMode('reject')} />
        </View>
      ) : null}

      {mode === 'reject' ? (
        <Card style={styles.gap}>
          <TextField
            label={d.rejectReason}
            hint={d.rejectReasonHint}
            value={reason}
            onChangeText={setReason}
            maxLength={300}
            multiline
            autoFocus
          />
          <View style={styles.actions}>
            <Button label={d.cancel} variant="ghost" style={styles.flex} onPress={() => setMode('idle')} />
            <Button
              label={d.rejectConfirm}
              variant="danger"
              style={styles.flex}
              loading={busy}
              disabled={reason.trim().length < 3}
              onPress={() =>
                act(() => decideExpense(expense.id, false, reason.trim()).then(() => decided('rejected')), d.rejected)
              }
            />
          </View>
        </Card>
      ) : null}

      <Text variant="label" tone="muted">
        {d.paidBy}
      </Text>
      <Card style={styles.gap}>
        {expense.payers.map((p) => (
          <View key={p.member_id} style={styles.row}>
            <Text style={styles.flex}>{name(p.member_id)}</Text>
            <Amount cents={p.amount_cents} currency={expense.currency} />
          </View>
        ))}
      </Card>

      <Text variant="label" tone="muted">
        {d.split} · {t.expenses.splitKinds[expense.split]}
      </Text>
      <Card style={styles.gap}>
        {expense.shares.map((s) => (
          <View key={s.member_id} style={styles.row}>
            <Text style={styles.flex}>{name(s.member_id)}</Text>
            <Amount cents={s.amount_cents} currency={expense.currency} />
          </View>
        ))}
      </Card>

      {expense.approvals.length > 0 ? (
        <>
          <Text variant="label" tone="muted">
            {d.approvals}
          </Text>
          <Card style={styles.gap}>
            {expense.approvals.map((a) => (
              <View key={a.member_id} style={styles.row}>
                <Text style={styles.flex}>{name(a.member_id)}</Text>
                <Text
                  tone={a.decision === 'rejected' ? 'danger' : a.decision ? 'primary' : 'muted'}
                  style={styles.flex}>
                  {a.decision === 'accepted'
                    ? d.approvalAccepted
                    : a.decision === 'rejected'
                      ? d.approvalRejected(a.reason ?? '')
                      : d.approvalPending}
                </Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <Text variant="label" tone="muted">
        {r.title}
      </Text>
      <Card style={styles.gap}>
        {expense.receipt_path ? (
          <Button label={r.view} variant="secondary" onPress={() => openReceipt(expense.receipt_path!)} />
        ) : (
          <Text tone="muted">{r.none}</Text>
        )}
        {writer ? (
          <>
            <Button
              label={expense.receipt_path ? r.replace : r.add}
              variant="ghost"
              loading={busy}
              onPress={pickReceipt}
            />
            <Text variant="caption" tone="muted">
              {r.hint}
            </Text>
          </>
        ) : null}
      </Card>

      {expense.note ? <Text tone="muted">{expense.note}</Text> : null}
      <Text variant="caption" tone="muted">
        {d.createdBy(creator, formatDateEs(expense.created_at))}
      </Text>

      {manage && mode === 'idle' ? (
        <View style={styles.actions}>
          <Button
            label={d.edit}
            variant="secondary"
            style={styles.flex}
            onPress={() =>
              router.push({ pathname: '/grupos/[id]/gasto/nuevo', params: { id: group.id, expenseId: expense.id } })
            }
          />
          <Button label={d.delete} variant="danger" style={styles.flex} onPress={() => setMode('delete')} />
        </View>
      ) : null}

      {mode === 'delete' ? (
        <Card style={styles.gap}>
          <Text variant="bodyStrong">{d.deleteTitle}</Text>
          <Text tone="muted">{d.deleteBody}</Text>
          <TextField label={d.deleteReason} value={reason} onChangeText={setReason} maxLength={300} />
          <View style={styles.actions}>
            <Button label={d.cancel} variant="ghost" style={styles.flex} onPress={() => setMode('idle')} />
            <Button
              label={d.deleteConfirm}
              variant="danger"
              style={styles.flex}
              loading={busy}
              onPress={() => act(() => deleteExpense(expense.id, reason.trim() || undefined), d.deletedOk, router.back)}
            />
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: { width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  gap: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  actions: { flexDirection: 'row', gap: space.md },
});
