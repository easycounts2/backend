import * as Crypto from 'expo-crypto';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/components/CategoryIcon';
import { Button, Card, Checkbox, ChipGroup, Notice, Screen, Spinner, Text, TextField } from '@/components/ui';
import { formatCents } from '@/domain';
import { expenseErrorMessage, getExpense, listPreapprovals, listRules, saveExpense } from '@/features/expenses/api';
import { expectedMode } from '@/features/expenses/approvalRules';
import { CATEGORY_IDS } from '@/features/expenses/categories';
import {
  computeDraft,
  defaultValues,
  type ExpenseDraft,
  formatBasisPoints,
  myBalanceEffect,
} from '@/features/expenses/draft';
import { formatDateEs, isoDate, parseDateEs } from '@/features/expenses/rules';
import type { ApprovalRule, Preapproval, SplitKind } from '@/features/expenses/types';
import { useGroup } from '@/features/groups/hooks';
import { activeMembers, canWrite, myMember, sortMembers } from '@/features/groups/rules';
import { t } from '@/i18n';
import { analytics, track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { radius, space, touchTarget, useTheme } from '@/theme';

const KINDS: SplitKind[] = ['equal', 'percent', 'exact', 'shares'];

export default function ExpenseForm() {
  const { id, expenseId } = useLocalSearchParams<{ id: string; expenseId?: string }>();
  const { session } = useAuth();
  const { colors } = useTheme();
  const { data: group, loading } = useGroup(id);
  const editing = Boolean(expenseId);

  const [edited, setDraft] = useState<ExpenseDraft | null>(null);
  const [date, setDate] = useState(formatDateEs(isoDate()));
  const [note, setNote] = useState('');
  const [extraordinary, setExtraordinary] = useState(false);
  const [preapprovalId, setPreapprovalId] = useState<string | null>(null);
  const [preapprovals, setPreapprovals] = useState<Preapproval[]>([]);
  const [rules, setRules] = useState<ApprovalRule[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const members = useMemo(() => (group ? sortMembers(activeMembers(group)) : []), [group]);
  const me = group ? myMember(group, session?.user.id ?? null) : null;
  const agreed = useMemo(
    () => Object.fromEntries(members.map((m) => [m.id, m.default_basis_points ?? null])),
    [members],
  );
  const hasAgreed = members.reduce((a, m) => a + (m.default_basis_points ?? 0), 0) === 10000;

  // Gasto nuevo: pagas tú y se reparte entre todos (o con el reparto acordado del grupo).
  const initial = useMemo<ExpenseDraft | null>(() => {
    if (!group || expenseId) return null;
    const ids = members.map((m) => m.id);
    const kind: SplitKind = hasAgreed ? 'percent' : 'equal';
    return {
      description: '',
      amount: '',
      category: null,
      payerId: me?.id ?? ids[0] ?? null,
      kind,
      participants: ids,
      values: defaultValues(kind, ids, { agreed }),
    };
  }, [group, expenseId, members, me?.id, agreed, hasAgreed]);

  // Primer gasto en menos de 30 s (objetivo 4.5): se cronometra desde que se abre el formulario.
  useEffect(() => {
    if (!expenseId) analytics.startTimer('expense');
  }, [expenseId]);

  // Edición: se carga el gasto y se rellena el formulario con lo guardado.
  useEffect(() => {
    if (!expenseId) return;
    let alive = true;
    void getExpense(expenseId).then((e) => {
      if (!alive) return;
      if (!e) return setNotice(t.groups.detail.notFound);
      const values: Record<string, string> = {};
      for (const s of e.shares) {
        if (e.split === 'percent') values[s.member_id] = formatBasisPoints(s.weight ?? 0);
        if (e.split === 'shares') values[s.member_id] = String(s.weight ?? 0);
        if (e.split === 'exact') values[s.member_id] = (s.amount_cents / 100).toFixed(2).replace('.', ',');
      }
      setDraft({
        description: e.description,
        amount: (e.amount_cents / 100).toFixed(2).replace('.', ','),
        category: e.category,
        payerId: e.payers[0]?.member_id ?? null,
        payerAmounts:
          e.payers.length > 1
            ? Object.fromEntries(
                e.payers.map((p) => [p.member_id, (p.amount_cents / 100).toFixed(2).replace('.', ',')]),
              )
            : null,
        kind: e.split,
        participants: e.shares.map((s) => s.member_id),
        values,
      });
      setDate(formatDateEs(e.spent_at));
      setNote(e.note ?? '');
      setExtraordinary(e.is_extraordinary);
      setPreapprovalId(e.preapproval_id);
    });
    return () => {
      alive = false;
    };
  }, [expenseId]);

  useEffect(() => {
    if (group?.requires_approval)
      void listPreapprovals(group.id)
        .then(setPreapprovals)
        .catch(() => undefined);
  }, [group?.id, group?.requires_approval]);

  useEffect(() => {
    if (group?.id)
      void listRules(group.id)
        .then(setRules)
        .catch(() => undefined);
  }, [group?.id]);

  const draft = edited ?? initial;

  if ((loading && !group) || (group && !draft && !notice)) {
    return (
      <Screen>
        <Spinner accessibilityLabel={t.common.loading} />
      </Screen>
    );
  }
  if (!group || !draft || !canWrite(me?.role) || group.archived_at) {
    return (
      <Screen>
        <Notice message={notice ?? t.groups.detail.readOnly} />
        <Button label={t.common.back} variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const f = t.expenses.form;
  const currency = group.currency;
  const result = computeDraft(draft, currency);
  const spentAt = parseDateEs(date);
  const descriptionError = tried && !draft.description.trim() ? f.errors.description : null;
  const usable = preapprovals.filter((p) => p.status === 'approved' || (p.status === 'used' && p.id === preapprovalId));
  const update = (patch: Partial<ExpenseDraft>) => setDraft({ ...draft, ...patch });

  function setKind(kind: SplitKind) {
    update({ kind, values: defaultValues(kind, draft!.participants, { total: result.total, agreed }) });
  }

  function toggle(memberId: string, on: boolean) {
    const ordered = members.map((m) => m.id);
    const participants = ordered.filter((mid) => (mid === memberId ? on : draft!.participants.includes(mid)));
    update({ participants, values: defaultValues(draft!.kind, participants, { total: result.total, agreed }) });
  }

  async function save() {
    setTried(true);
    setNotice(null);
    if (!draft!.description.trim() || result.error || !result.total || !spentAt) return;
    setSaving(true);
    const input = {
      groupId: group!.id,
      expenseId: expenseId ?? null,
      description: draft!.description.trim(),
      amountCents: result.total,
      payers: result.payers,
      shares: result.shares,
      split: draft!.kind,
      category: draft!.category,
      spentAt,
      note: note.trim() || null,
      isExtraordinary: extraordinary,
      preapprovalId: extraordinary ? preapprovalId : null,
    };
    // Mismo contenido = misma clave: un doble toque o un reintento tras un corte no duplica el gasto.
    const fingerprint = JSON.stringify(input);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: Crypto.randomUUID() };
    }
    try {
      await saveExpense({ ...input, clientKey: attempt.current.key });
      if (!expenseId) {
        const duration = analytics.stopTimer('expense');
        const payers = result.payers.length > 1 ? 'many' : 'one';
        analytics
          .isFirst('expense_created')
          .then((first) => track('expense_created', { first, split: draft!.kind, payers, source: 'manual', duration }))
          .catch(() => undefined);
      }
      router.back();
    } catch (e) {
      setNotice(expenseErrorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const effect = myBalanceEffect(result, me?.id);
  const perPerson =
    draft.kind === 'equal' && result.split && draft.participants.length > 0
      ? f.eachOne(formatCents(Math.max(...Object.values(result.split)), currency))
      : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: editing ? f.titleEdit : f.titleNew }} />
      <Text variant="title" accessibilityRole="header">
        {editing ? f.titleEdit : f.titleNew}
      </Text>
      {editing ? <Notice tone="info" message={f.editWarning} /> : null}

      <TextField
        label={f.amount}
        placeholder={f.amountPlaceholder}
        keyboardType="decimal-pad"
        inputMode="decimal"
        value={draft.amount}
        onChangeText={(amount) => update({ amount })}
        error={tried && result.total === null ? f.errors.amount : null}
        style={styles.amount}
        autoFocus={!editing}
      />
      <TextField
        label={f.description}
        placeholder={f.descriptionPlaceholder}
        value={draft.description}
        onChangeText={(description) => update({ description })}
        maxLength={120}
        error={descriptionError}
      />

      <Text variant="caption" tone="muted">
        {f.category}
      </Text>
      <View style={styles.categories} accessibilityRole="radiogroup" accessibilityLabel={f.category}>
        {CATEGORY_IDS.map((c) => {
          const selected = draft.category === c;
          return (
            <Pressable
              key={c}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={t.expenses.categories[c]}
              onPress={() => update({ category: selected ? null : c })}
              style={[
                styles.category,
                {
                  borderColor: selected ? colors.primary : colors.border,
                  backgroundColor: selected ? colors.primarySoft : colors.surface,
                },
              ]}>
              <CategoryIcon name={c} color={selected ? colors.primary : colors.text} />
              <Text variant="caption" tone={selected ? 'primary' : 'default'} numberOfLines={1}>
                {t.expenses.categories[c]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <TextField
        label={f.date}
        placeholder={f.datePlaceholder}
        value={date}
        onChangeText={setDate}
        keyboardType="numbers-and-punctuation"
        error={tried && !spentAt ? f.dateInvalid : null}
      />

      {draft.payerAmounts ? (
        <Card style={styles.gap}>
          <Text variant="label" tone="muted">
            {f.paidBy}
          </Text>
          {members.map((m) => (
            <View key={m.id} style={styles.row}>
              <Text style={styles.flex} numberOfLines={1}>
                {m.display_name}
              </Text>
              <TextField
                label={f.paidAmount(m.display_name)}
                hideLabel
                value={draft.payerAmounts?.[m.id] ?? ''}
                onChangeText={(v) => update({ payerAmounts: { ...draft.payerAmounts, [m.id]: v } })}
                keyboardType="decimal-pad"
                placeholder="0,00"
                style={styles.valueInput}
              />
            </View>
          ))}
          <Button label={f.onePayer} variant="ghost" onPress={() => update({ payerAmounts: null })} />
        </Card>
      ) : (
        <>
          <ChipGroup
            label={f.paidBy}
            options={members.map((m) => ({ value: m.id, label: m.display_name }))}
            value={draft.payerId ?? ''}
            onChange={(payerId) => update({ payerId })}
          />
          {members.length > 1 ? (
            <Button
              label={f.severalPayers}
              variant="ghost"
              onPress={() =>
                update({
                  payerAmounts: Object.fromEntries(
                    members.map((m) => [m.id, m.id === draft.payerId && draft.amount ? draft.amount : '']),
                  ),
                })
              }
            />
          ) : null}
        </>
      )}

      <Card style={styles.gap}>
        <Text variant="label" tone="muted">
          {f.splitBetween}
        </Text>
        {members.map((m) => (
          <Checkbox
            key={m.id}
            label={m.display_name}
            checked={draft.participants.includes(m.id)}
            onChange={(on) => toggle(m.id, on)}
          />
        ))}
      </Card>

      <ChipGroup
        label={f.splitHow}
        options={KINDS.map((k) => ({ value: k, label: t.expenses.splitKinds[k] }))}
        value={draft.kind}
        onChange={setKind}
      />
      {draft.kind === 'percent' && hasAgreed ? (
        <Text variant="caption" tone="muted">
          {f.agreed}
        </Text>
      ) : null}

      <Card style={styles.gap}>
        {draft.participants.map((mid) => {
          const m = members.find((x) => x.id === mid);
          const share = result.split?.[mid];
          return (
            <View key={mid} style={styles.row}>
              <Text style={styles.flex} numberOfLines={1}>
                {m?.display_name}
              </Text>
              {draft.kind !== 'equal' ? (
                <TextField
                  label={f.perPersonLabel(m?.display_name ?? '')}
                  hideLabel
                  value={draft.values[mid] ?? ''}
                  onChangeText={(v) => update({ values: { ...draft.values, [mid]: v } })}
                  keyboardType={draft.kind === 'shares' ? 'number-pad' : 'decimal-pad'}
                  style={styles.valueInput}
                />
              ) : null}
              <Text variant="amount" style={styles.result}>
                {share !== undefined ? formatCents(share, currency) : '—'}
              </Text>
            </View>
          );
        })}
        <Text
          variant="bodyStrong"
          tone={result.error && result.total ? 'danger' : 'primary'}
          accessibilityLiveRegion="polite">
          {result.total === null ? ' ' : (result.error ?? perPerson ?? f.balanced)}
        </Text>
        {effect !== null ? (
          <Text variant="caption" tone="muted" accessibilityLiveRegion="polite">
            {effect > 0
              ? f.effectOwed(formatCents(effect, currency))
              : effect < 0
                ? f.effectOwe(formatCents(-effect, currency))
                : f.effectNone}
          </Text>
        ) : null}
        {result.total ? (
          <Text variant="caption" tone="muted" accessibilityLiveRegion="polite">
            {t.expenses.rules.preview(
              t.expenses.detail.modes[
                extraordinary && preapprovalId
                  ? 'preapproved'
                  : expectedMode(rules, draft.category, result.total, Boolean(group.auto_accept))
              ],
            )}
          </Text>
        ) : null}
      </Card>

      {group.requires_approval ? (
        <Card style={styles.gap}>
          <Checkbox label={f.extraordinary} checked={extraordinary} onChange={setExtraordinary} />
          <Text variant="caption" tone="muted">
            {f.extraordinaryHint}
          </Text>
          {extraordinary ? (
            usable.length > 0 ? (
              <ChipGroup
                label={f.preapproval}
                options={usable.map((p) => ({
                  value: p.id,
                  label: `${p.description} · ${t.expenses.preapprovals.upTo(formatCents(p.max_amount_cents, currency))}`,
                }))}
                value={preapprovalId ?? ''}
                onChange={setPreapprovalId}
              />
            ) : (
              <Notice tone="info" message={f.noPreapprovals} />
            )
          ) : null}
        </Card>
      ) : null}

      <TextField
        label={f.note}
        placeholder={f.notePlaceholder}
        value={note}
        onChangeText={setNote}
        maxLength={500}
        multiline
      />

      <Text variant="caption" tone="muted">
        {group.auto_accept ? f.autoNote : f.approvalNote}
      </Text>
      <Notice message={notice} />
      <Button
        label={editing ? f.saveEdit : f.save}
        loading={saving}
        disabled={Boolean(result.error) && tried}
        onPress={save}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  amount: { fontSize: 28, minHeight: 64 },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  category: {
    minHeight: touchTarget,
    width: '31%',
    flexGrow: 1,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.sm,
    alignItems: 'center',
    gap: space.xs,
  },
  gap: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  valueInput: { width: 88, textAlign: 'right' },
  result: { minWidth: 84, textAlign: 'right' },
});
