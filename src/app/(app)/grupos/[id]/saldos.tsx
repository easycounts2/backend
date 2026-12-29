import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Fragment, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Mark } from '@/components/brand';
import {
  Amount,
  AnimatedAmount,
  Avatar,
  Button,
  Columns,
  ListRow,
  Notice,
  Rule,
  Screen,
  Section,
  Text,
  TextField,
  useWide,
} from '@/components/ui';
import type { CurrencyCode } from '@/domain';
import { confirmSettlement, expenseErrorMessage, voidSettlement } from '@/features/expenses/api';
import { buildCsv, buildReportHtml, exportFileName } from '@/features/expenses/export';
import { useLedger } from '@/features/expenses/hooks';
import { shareCsv, sharePdf } from '@/features/expenses/share';
import { explainBalance, formatDateEs, isoDate, netOf, suggestedTransfers } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { canWrite, isAdminRole, myMember } from '@/features/groups/rules';
import { BalanceBars } from '@/features/ledger/BalanceBars';
import { LoadState } from '@/components/LoadState';
import { useNoMessages } from '@/features/safety/api';
import { PhrasePicker } from '@/features/safety/PhrasePicker';
import { t } from '@/i18n';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';
import { useMoney } from '@/lib/discreet';

export default function Balances() {
  const money = useMoney();
  const wide = useWide();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, isGuest } = useAuth();
  const userId = session?.user.id ?? null;
  const { data: group, loading: groupLoading, error: groupError, reload: reloadGroup } = useGroup(id);
  const { data, loading, error, reload } = useLedger(id);
  const [voiding, setVoiding] = useState<string | null>(null);
  const [explain, setExplain] = useState(false);
  const [reason, setReason] = useState('');
  const { on: quiet } = useNoMessages(id);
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
  const writer = canWrite(me?.role, isGuest) && !group.archived_at;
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
      <View style={styles.block}>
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
                  l.kind === 'expense' ? b.explainExpense(money(l.paid, currency), money(l.share, currency)) : null,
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
      </View>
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

  const settle = (from: string, to: string) => () =>
    router.push({ pathname: '/grupos/[id]/liquidar', params: { id: group.id, from, to } });
  const label = (mid: string) => (mid === me?.id ? t.groups.you : name(mid));
  /** Contigo se dice «te paga» o «pagas»: nadie se lee por su nombre en tercera persona. */
  const pays = (from: string, to: string) =>
    from === me?.id ? b.youPay(name(to)) : to === me?.id ? b.paysYou(name(from)) : b.pays(name(from), name(to));
  const paid = (from: string, to: string) =>
    from === me?.id
      ? b.explainPaidTo(name(to))
      : to === me?.id
        ? b.explainPaidBy(name(from))
        : b.pays(name(from), name(to));
  const mineFirst = [...transfers].sort(
    (x, y) => Number(y.from === me?.id || y.to === me?.id) - Number(x.from === me?.id || x.to === me?.id),
  );
  const myTransfer = writer ? transfers.find((x) => x.from === me?.id || x.to === me?.id) : undefined;
  const action = myTransfer ? <Button label={b.settle} onPress={settle(myTransfer.from, myTransfer.to)} /> : null;

  return (
    <Screen title={b.title} wide dock={wide ? null : action}>
      <Stack.Screen options={{ title: b.title }} />
      <Columns
        lead={
          <>
            <Text variant="display" accessibilityRole="header">
              {b.title}
            </Text>
            <Notice message={error} />
            {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
            {transfers.length ? (
              <BalanceBars
                currency={currency as CurrencyCode}
                people={data.balances.map((r) => ({ id: r.member_id, name: label(r.member_id), net: r.net_cents }))}
              />
            ) : data.balances.length ? (
              <View style={styles.square}>
                <Mark size={200} label={b.allEven} />
                <Text variant="heading" style={styles.center}>
                  {b.allEven}
                </Text>
              </View>
            ) : null}
            {wide ? action : null}
          </>
        }>
        {transfers.length ? (
          <Section label={b.suggested}>
            {mineFirst.map((tr) => (
              <Fragment key={`${tr.from}-${tr.to}`}>
                <View style={styles.row}>
                  <Text variant="bodyStrong" style={styles.flex}>
                    {pays(tr.from, tr.to)}
                  </Text>
                  <Amount cents={tr.amount} currency={currency} />
                </View>
                {/* El tuyo ya está en el botón principal; aquí, los que un administrador puede apuntar. */}
                {writer && tr !== myTransfer && (me?.id === tr.from || me?.id === tr.to || isAdminRole(me?.role)) ? (
                  <Button
                    label={b.settleOf(label(tr.from))}
                    variant="ghost"
                    style={styles.start}
                    onPress={settle(tr.from, tr.to)}
                  />
                ) : null}
                <Rule />
              </Fragment>
            ))}
            <Text variant="caption" tone="muted" style={styles.foot}>
              {b.suggestedHint}
            </Text>
          </Section>
        ) : null}

        <Section label={t.groups.detail.members}>
          {rows.length === 0 ? (
            <Text tone="muted" style={styles.block}>
              {b.allEven}
            </Text>
          ) : null}
          {rows.map((r) => (
            <Fragment key={r.member_id}>
              <View style={styles.row}>
                <Avatar name={name(r.member_id)} size={40} />
                <View style={styles.flex}>
                  <Text variant="bodyStrong">{label(r.member_id)}</Text>
                  <Text variant="caption" tone="muted">
                    {`${b.paid} ${money(r.paid_cents, currency)} · ${b.owed} ${money(r.owed_cents, currency)}`}
                  </Text>
                </View>
                <AnimatedAmount cents={r.net_cents} currency={currency} signed />
              </View>
              <Rule />
            </Fragment>
          ))}
          {me && rows.length ? (
            <ListRow label={explain ? b.hideExplain : b.explain} onPress={() => setExplain((v) => !v)} />
          ) : null}
          {me && explain ? renderExplain() : null}
        </Section>

        <Section label={b.history}>
          {data.settlements.length === 0 ? (
            <Text tone="muted" style={styles.block}>
              {b.noHistory}
            </Text>
          ) : null}
          {data.settlements.map((st) => (
            <Fragment key={st.id}>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Text variant="bodyStrong" style={st.voided_at ? styles.voided : undefined}>
                    {paid(st.from_member, st.to_member)}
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
              {voiding === st.id ? (
                <View style={styles.block}>
                  <Text variant="bodyStrong">{s.voidTitle}</Text>
                  <Text tone="muted">{s.voidBody}</Text>
                  {quiet ? (
                    <PhrasePicker kind="reason" label={s.voidReason} value={reason} onChange={setReason} />
                  ) : (
                    <TextField label={s.voidReason} value={reason} onChangeText={setReason} maxLength={300} />
                  )}
                  <View style={styles.actions}>
                    <Button
                      label={t.expenses.detail.cancel}
                      variant="secondary"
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
              ) : st.voided_at ? null : (
                <View style={styles.actions}>
                  {!st.confirmed_at && me?.id === st.to_member && !group.archived_at ? (
                    <Button
                      label={b.confirmReceived}
                      variant="secondary"
                      loading={busy}
                      onPress={() => doConfirm(st.id)}
                    />
                  ) : null}
                  {canVoid(st.created_by, st.from_member, st.to_member) ? (
                    <Button label={s.void} variant="ghost" onPress={() => setVoiding(st.id)} />
                  ) : null}
                </View>
              )}
              <Rule />
            </Fragment>
          ))}
        </Section>

        <Section label={t.expenses.export.title}>
          <ListRow icon="informe" label={t.expenses.export.pdf} disabled={busy} onPress={() => void doExport('pdf')} />
          <Rule />
          <ListRow icon="informe" label={t.expenses.export.csv} disabled={busy} onPress={() => void doExport('csv')} />
          <Rule />
          {writer ? (
            <ListRow
              icon="reparto"
              label={t.expenses.importCsv.title}
              onPress={() => router.push({ pathname: '/grupos/[id]/importar', params: { id: group.id } })}
            />
          ) : null}
          <Text variant="caption" tone="muted" style={styles.foot}>
            {t.expenses.export.hint}
          </Text>
        </Section>
      </Columns>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.sm },
  block: { gap: space.md, paddingVertical: space.lg },
  foot: { paddingTop: space.md },
  start: { alignSelf: 'flex-start', marginLeft: -space.xl },
  actions: { flexDirection: 'row', gap: space.md, paddingBottom: space.sm },
  square: { alignItems: 'center', gap: space.xl, paddingVertical: space.xxl },
  center: { textAlign: 'center' },
  flex: { flex: 1 },
  voided: { textDecorationLine: 'line-through' },
});
