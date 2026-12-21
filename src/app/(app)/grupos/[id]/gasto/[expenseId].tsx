import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ApprovalSeal } from '@/components/brand';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Amount, Button, Card, Notice, Screen, Spinner, Text, TextField } from '@/components/ui';
import { type CurrencyCode } from '@/domain';
import {
  answerInfo,
  askInfo,
  decideExpense,
  deleteExpense,
  disputeExpense,
  expenseErrorMessage,
  receiptUrl,
  uploadReceipt,
  withdrawDispute,
} from '@/features/expenses/api';
import { canDispute, hasOpenQuestion } from '@/features/expenses/approvalRules';
import { categoryLabel } from '@/features/expenses/categories';
import { useExpense } from '@/features/expenses/hooks';
import { canManageExpense, formatDateEs, isoDate, needsMyDecision } from '@/features/expenses/rules';
import { CalmWritingHelp } from '@/features/expenses/CalmWritingHelp';
import { useGroup } from '@/features/groups/hooks';
import { canWrite, myMember } from '@/features/groups/rules';
import { t } from '@/i18n';
import { analytics, track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { radius, space, useTheme } from '@/theme';
import { useMoney } from '@/lib/discreet';

export default function ExpenseDetail() {
  const money = useMoney();
  const { id, expenseId } = useLocalSearchParams<{ id: string; expenseId: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { colors } = useTheme();
  const { data: group } = useGroup(id);
  const { data: expense, loading, error, reload } = useExpense(expenseId);
  const [mode, setMode] = useState<'idle' | 'reject' | 'delete' | 'ask' | 'answer' | 'dispute'>('idle');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  // Tras aceptar: el sello con tu parte entrando en el saldo (en vez de un aviso de texto).
  const [sealed, setSealed] = useState(false);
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
  const myApproval = expense.approvals.find((a) => a.member_id === me?.id);
  const mine =
    (needsMyDecision(expense, me?.id) || myApproval?.decision === 'info') &&
    expense.status === 'pending' &&
    !group.archived_at;
  const localDate = (ts: string) => formatDateEs(isoDate(new Date(ts)));
  const now = Date.now();
  const writer = canWrite(me?.role) && !group.archived_at;
  const r = t.expenses.receipt;

  async function pickReceipt() {
    setNotice(null);
    // El selector del sistema no necesita permiso (iOS 11+ y Android): nada de avisos previos.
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
  const openQuestion = hasOpenQuestion(expense);
  const disputable = canDispute(expense, me?.id, userId) && !group.archived_at;
  const myDispute = expense.status === 'disputed' && !!me && expense.disputed_by === me.id;
  const messages = [...(expense.messages ?? [])].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));

  function decided(decision: 'accepted' | 'rejected') {
    analytics
      .isFirst('expense_decided')
      .then((first) => track('expense_decided', { decision, first }))
      .catch(() => undefined);
  }

  async function act(fn: () => Promise<unknown>, ok: string, after?: () => void, seal = false) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setMode('idle');
      setReason('');
      if (seal) setSealed(true);
      else setNotice({ message: ok, tone: 'info' });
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
        <Text variant="title">{money(expense.amount_cents, expense.currency)}</Text>
        {expense.orig_currency && expense.orig_amount_cents && expense.fx_rate && expense.fx_date ? (
          <Text variant="caption" tone="muted">
            {t.expenses.form.fx.shown(
              money(expense.orig_amount_cents, expense.orig_currency),
              String(expense.fx_rate).replace('.', ','),
              formatDateEs(expense.fx_date),
            )}
          </Text>
        ) : null}
      </View>

      <Text variant="bodyStrong" tone={expense.status === 'rejected' ? 'danger' : 'primary'}>
        {t.expenses.status[expense.status]}
        {expense.is_extraordinary ? ` · ${t.expenses.list.extraordinary}` : ''}
      </Text>
      {expense.approval_mode ? (
        <Text variant="caption" tone="muted">
          {d.modes[expense.approval_mode]}
        </Text>
      ) : null}
      {expense.status === 'pending' ? <Notice tone="info" message={d.notCounting} /> : null}
      {expense.status === 'pending' && expense.decide_by ? (
        <Text variant="caption" tone="muted">
          {d.decideBy(localDate(expense.decide_by))}
        </Text>
      ) : null}
      {expense.status === 'accepted' &&
      expense.approval_mode === 'inform' &&
      expense.decide_by &&
      Date.parse(expense.decide_by) > now ? (
        <Text variant="caption" tone="muted">
          {d.disputeBy(localDate(expense.decide_by))}
        </Text>
      ) : null}
      {expense.status === 'accepted' &&
      expense.approval_mode === 'urgent' &&
      expense.doc_due &&
      !expense.receipt_path ? (
        <Notice tone="info" message={d.docDue(formatDateEs(expense.doc_due))} />
      ) : null}
      {expense.status === 'rejected' ? <Notice message={d.rejectedNotice} /> : null}
      {expense.status === 'disputed' ? <Notice message={d.disputedNotice} /> : null}
      {openQuestion && manage ? <Notice tone="info" message={d.waitingAnswer} /> : null}
      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
      {sealed && me ? (
        <ApprovalSeal
          shareCents={expense.shares.find((x) => x.member_id === me.id)?.amount_cents ?? 0}
          currency={expense.currency as CurrencyCode}
          title={d.sealTitle}
          body={d.accepted}
        />
      ) : null}

      {mine && mode === 'idle' ? (
        <View style={styles.actions}>
          <Button
            label={d.accept}
            loading={busy}
            style={styles.flex}
            onPress={() =>
              act(() => decideExpense(expense.id, true).then(() => decided('accepted')), d.accepted, undefined, true)
            }
          />
          <Button label={d.reject} variant="secondary" style={styles.flex} onPress={() => setMode('reject')} />
        </View>
      ) : null}
      {mine && mode === 'idle' && myApproval?.decision !== 'info' ? (
        <Button label={d.askInfo} variant="ghost" onPress={() => setMode('ask')} />
      ) : null}
      {openQuestion && manage && mode === 'idle' ? (
        <Button label={d.answer} variant="secondary" onPress={() => setMode('answer')} />
      ) : null}
      {disputable && mode === 'idle' ? (
        <Button label={d.dispute} variant="ghost" onPress={() => setMode('dispute')} />
      ) : null}
      {myDispute && mode === 'idle' ? (
        <Button
          label={d.withdraw}
          variant="secondary"
          loading={busy}
          onPress={() => act(() => withdrawDispute(expense.id), d.withdrawn)}
        />
      ) : null}

      {mode === 'ask' || mode === 'answer' || mode === 'dispute' ? (
        <Card style={styles.gap}>
          <TextField
            label={mode === 'ask' ? d.askInfoLabel : mode === 'answer' ? d.answerLabel : d.disputeLabel}
            hint={mode === 'ask' ? d.askInfoHint : mode === 'dispute' ? d.disputeHint : undefined}
            value={reason}
            onChangeText={setReason}
            maxLength={500}
            multiline
            autoFocus
          />
          <CalmWritingHelp mode={mode} value={reason} onChange={setReason} />
          <View style={styles.actions}>
            <Button label={d.cancel} variant="ghost" style={styles.flex} onPress={() => setMode('idle')} />
            <Button
              label={mode === 'ask' ? d.askInfoConfirm : mode === 'answer' ? d.answerConfirm : d.disputeConfirm}
              variant={mode === 'dispute' ? 'danger' : 'primary'}
              style={styles.flex}
              loading={busy}
              disabled={reason.trim().length < (mode === 'answer' ? 2 : 3)}
              onPress={() =>
                mode === 'ask'
                  ? act(() => askInfo(expense.id, reason.trim()), d.asked)
                  : mode === 'answer'
                    ? act(() => answerInfo(expense.id, reason.trim()), d.answered)
                    : act(() => disputeExpense(expense.id, reason.trim()), d.disputed)
              }
            />
          </View>
        </Card>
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
          <CalmWritingHelp mode="reject" value={reason} onChange={setReason} />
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
                  tone={a.decision === 'rejected' ? 'danger' : a.decision === 'accepted' ? 'primary' : 'muted'}
                  style={styles.flex}>
                  {a.decision === 'accepted'
                    ? a.by_silence
                      ? d.approvalSilence
                      : d.approvalAccepted
                    : a.decision === 'rejected'
                      ? d.approvalRejected(a.reason ?? '')
                      : a.decision === 'info'
                        ? d.approvalInfo(a.reason ?? '')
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

      {messages.length > 0 ? (
        <>
          <Text variant="label" tone="muted">
            {d.history}
          </Text>
          <Card style={styles.gap}>
            {messages.map((m) => (
              <View key={m.id} style={styles.message}>
                <Text variant="caption" tone="muted">
                  {[
                    d.messageKinds[m.kind],
                    m.member_id ? name(m.member_id) : d.systemAuthor,
                    localDate(m.created_at),
                  ].join(' · ')}
                </Text>
                <Text>{m.body}</Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}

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
  message: { gap: space.xs },
});
