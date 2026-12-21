import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Amount, AnimatedAmount, Avatar, Button, Card, Notice, Screen, Text, TextField } from '@/components/ui';
import { formatCents } from '@/domain';
import { confirmSettlement, expenseErrorMessage, voidSettlement } from '@/features/expenses/api';
import { buildCsv, buildReportHtml, exportFileName } from '@/features/expenses/export';
import { useLedger } from '@/features/expenses/hooks';
import { shareCsv, sharePdf } from '@/features/expenses/share';
import { explainBalance, formatDateEs, isoDate, netOf, suggestedTransfers } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { canWrite, isAdminRole, myMember } from '@/features/groups/rules';
import { LoadState } from '@/components/LoadState';
import { t } from '@/i18n';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';

export default function Balances() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { data: group, loading: groupLoading, error: groupError, reload: reloadGroup } = useGroup(id);
  const { data, loading, error, reload } = useLedger(id);
  const [voiding, setVoiding] = useState<string | null>(null);
  const [explain, setExplain] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  if (!group || (loading && data.balances.length === 0)) {
    return (
      <LoadState
        loading={groupLoading || loading}
        error={groupError ?? error}
        onRetry={() => {
          void reloadGroup();
          void reload();
        }}
      />
    );
  }

  const b = t.expenses.balances;
  const s = t.expenses.settle;
  const me = myMember(group, userId);
  const writer = canWrite(me?.role) && !group.archived_at;
  const currency = group.currency;
  const names = new Map(group.members.map((m) => [m.id, m.display_name]));
  const name = (mid: string) => names.get(mid) ?? '?';
  const transfers = suggestedTransfers(data.balances);
  const rows = data.balances
    .filter((r) => r.net_cents !== 0 || r.paid_cents !== 0 || r.owed_cents !== 0)
    .sort((a, b2) => b2.net_cents - a.net_cents);

  const canVoid = (createdBy: string | null, from: string, to: string) =>
    writer && (createdBy === userId || me?.id === from || me?.id === to || isAdminRole(me?.role));

  function renderExplain() {
    const { lines, total } = explainBalance(data.expenses, data.settlements, me!.id);
    return (
      <Card style={styles.gap}>
        <Text variant="caption" tone="muted">
          {b.explainIntro}
        </Text>
        {lines.length === 0 ? <Text tone="muted">{b.explainEmpty}</Text> : null}
        {lines.map((l) => (
          <View key={`${l.kind}-${l.id}`} style={styles.row}>
            <View style={styles.flex}>
              <Text variant="bodyStrong">
                {l.kind === 'expense'
                  ? l.expense!.description
                  : l.effect > 0
                    ? b.explainPaidTo(name(l.counterpart!))
                    : b.explainPaidBy(name(l.counterpart!))}
              </Text>
              <Text variant="caption" tone="muted">
                {[
                  formatDateEs(l.date),
                  l.kind === 'expense'
                    ? b.explainExpense(formatCents(l.paid, currency), formatCents(l.share, currency))
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            <Amount cents={l.effect} currency={currency} />
          </View>
        ))}
        <View style={styles.row}>
          <Text variant="bodyStrong" style={styles.flex}>
            {b.explainTotal}
          </Text>
          <Amount cents={total} currency={currency} />
        </View>
        {total !== netOf(data.balances, me!.id) ? <Notice tone="info" message={b.explainPartial} /> : null}
      </Card>
    );
  }

  async function doExport(kind: 'csv' | 'pdf') {
    setBusy(true);
    setNotice(null);
    try {
      const started = Date.now();
      const today = isoDate();
      if (kind === 'csv') await shareCsv(exportFileName(group!.name, 'csv', today), buildCsv(group!, data));
      else await sharePdf(buildReportHtml(group!, data, formatDateEs(today)));
      track('export_done', { format: kind, duration: Date.now() - started });
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  async function doConfirm(sid: string) {
    setBusy(true);
    setNotice(null);
    try {
      await confirmSettlement(sid);
      track('settlement_confirmed');
      setNotice({ message: b.confirmedOk, tone: 'info' });
      await reload();
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  async function doVoid(sid: string) {
    setBusy(true);
    setNotice(null);
    try {
      await voidSettlement(sid, reason.trim() || undefined);
      setVoiding(null);
      setReason('');
      setNotice({ message: s.undone, tone: 'info' });
      await reload();
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: b.title }} />
      <Text variant="title" accessibilityRole="header">
        {b.title}
      </Text>
      <Notice message={error} />
      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}

      <Card style={styles.gap}>
        {rows.length === 0 ? <Text tone="muted">{b.allEven}</Text> : null}
        {rows.map((r) => (
          <View key={r.member_id} style={styles.row}>
            <Avatar name={name(r.member_id)} size={32} />
            <View style={styles.flex}>
              <Text variant="bodyStrong">
                {name(r.member_id)}
                {r.member_id === me?.id ? ` · ${t.groups.you}` : ''}
              </Text>
              <Text variant="caption" tone="muted">
                {`${b.paid} ${formatCents(r.paid_cents, currency)} · ${b.owed} ${formatCents(r.owed_cents, currency)}`}
              </Text>
            </View>
            <AnimatedAmount cents={r.net_cents} currency={currency} signed />
          </View>
        ))}
      </Card>

      <Text variant="label" tone="muted">
        {b.suggested}
      </Text>
      <Text variant="caption" tone="muted">
        {b.suggestedHint}
      </Text>
      <Card style={styles.gap}>
        {transfers.length === 0 ? <Text tone="muted">{b.allEven}</Text> : null}
        {transfers.map((tr) => (
          <View key={`${tr.from}-${tr.to}`} style={styles.gap}>
            <View style={styles.row}>
              <Text style={styles.flex}>{b.pays(name(tr.from), name(tr.to))}</Text>
              <Amount cents={tr.amount} currency={currency} />
            </View>
            {writer && (me?.id === tr.from || me?.id === tr.to || isAdminRole(me?.role)) ? (
              <Button
                label={b.settle}
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname: '/grupos/[id]/liquidar',
                    params: { id: group.id, from: tr.from, to: tr.to },
                  })
                }
              />
            ) : null}
          </View>
        ))}
      </Card>

      <Text variant="label" tone="muted">
        {b.history}
      </Text>
      <Card style={styles.gap}>
        {data.settlements.length === 0 ? <Text tone="muted">{b.noHistory}</Text> : null}
        {data.settlements.map((st) => (
          <View key={st.id} style={styles.gap}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text variant="bodyStrong" style={st.voided_at ? styles.voided : undefined}>
                  {b.pays(name(st.from_member), name(st.to_member))}
                </Text>
                <Text variant="caption" tone="muted">
                  {[
                    s.methods[st.method],
                    formatDateEs(st.settled_on),
                    st.voided_at ? b.voided : st.confirmed_at ? b.confirmed : b.unconfirmed,
                    st.note,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <Amount cents={st.amount_cents} currency={currency} />
            </View>
            {!st.voided_at && !st.confirmed_at && me?.id === st.to_member && !group.archived_at ? (
              <Button label={b.confirmReceived} variant="secondary" loading={busy} onPress={() => doConfirm(st.id)} />
            ) : null}
            {!st.voided_at && canVoid(st.created_by, st.from_member, st.to_member) && voiding !== st.id ? (
              <Button label={s.void} variant="ghost" onPress={() => setVoiding(st.id)} />
            ) : null}
            {voiding === st.id ? (
              <View style={styles.gap}>
                <Text variant="bodyStrong">{s.voidTitle}</Text>
                <Text tone="muted">{s.voidBody}</Text>
                <TextField label={s.voidReason} value={reason} onChangeText={setReason} maxLength={300} />
                <View style={styles.row}>
                  <Button
                    label={t.expenses.detail.cancel}
                    variant="ghost"
                    style={styles.flex}
                    onPress={() => setVoiding(null)}
                  />
                  <Button
                    label={s.void}
                    variant="danger"
                    style={styles.flex}
                    loading={busy}
                    onPress={() => doVoid(st.id)}
                  />
                </View>
              </View>
            ) : null}
          </View>
        ))}
      </Card>

      <Text variant="caption" tone="muted">
        {b.you}: {formatCents(netOf(data.balances, me?.id), currency)}
      </Text>
      {me ? (
        <Button label={explain ? b.hideExplain : b.explain} variant="ghost" onPress={() => setExplain((v) => !v)} />
      ) : null}
      {me && explain ? renderExplain() : null}

      <Text variant="label" tone="muted">
        {t.expenses.export.title}
      </Text>
      <Card style={styles.gap}>
        <Text variant="caption" tone="muted">
          {t.expenses.export.hint}
        </Text>
        <View style={styles.row}>
          <Button
            label={t.expenses.export.csv}
            variant="secondary"
            style={styles.flex}
            disabled={busy}
            onPress={() => void doExport('csv')}
          />
          <Button
            label={t.expenses.export.pdf}
            variant="secondary"
            style={styles.flex}
            disabled={busy}
            onPress={() => void doExport('pdf')}
          />
        </View>
        {writer ? (
          <Button
            label={t.expenses.importCsv.title}
            variant="ghost"
            onPress={() => router.push({ pathname: '/grupos/[id]/importar', params: { id: group.id } })}
          />
        ) : null}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  voided: { textDecorationLine: 'line-through' },
});
