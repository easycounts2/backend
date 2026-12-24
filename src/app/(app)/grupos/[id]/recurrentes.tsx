import * as Crypto from 'expo-crypto';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Amount, Button, Section, Checkbox, ChipGroup, Notice, Screen, Text, TextField } from '@/components/ui';
import { centsToInput, formatCents, parseAmount } from '@/domain';
import {
  deleteRecurring,
  expenseErrorMessage,
  listRecurring,
  pauseRecurring,
  saveRecurring,
} from '@/features/expenses/api';
import { computeDraft, defaultValues, formatBasisPoints } from '@/features/expenses/draft';
import { ruleSplit, stoppedBy } from '@/features/expenses/recurring';
import { formatDateEs, isoDate, parseDateEs } from '@/features/expenses/rules';
import { monthlyCommitment } from '@/features/expenses/summaries';
import type { Recurrence, RecurringExpense, SplitKind } from '@/features/expenses/types';
import { useGroup } from '@/features/groups/hooks';
import { activeMembers, canWrite, isAdminRole, myMember, sortMembers } from '@/features/groups/rules';
import { DuoCircle, shareFraction } from '@/components/brand';
import { LoadState } from '@/components/LoadState';
import { percentText, t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useMoney } from '@/lib/discreet';
import { space } from '@/theme';
import { useFocusLoad } from '@/lib/useFocusLoad';

interface Form {
  id: string | null;
  description: string;
  amount: string;
  payer: string | null;
  members: string[];
  split: SplitKind;
  /** Lo escrito para cada persona: porcentaje, partes o importe. */
  values: Record<string, string>;
  frequency: Recurrence;
  startOn: string;
  /** Clave del alta: la misma en cada reintento para que el servidor no duplique la regla. */
  key: string;
}

const KINDS: readonly SplitKind[] = ['equal', 'percent', 'exact', 'shares'];
const FREQS: readonly Recurrence[] = ['monthly', 'weekly', 'yearly'];

export default function RecurringScreen() {
  const money = useMoney();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, isGuest } = useAuth();
  const { data: group, loading: groupLoading, error: groupError, reload: reloadGroup } = useGroup(id);
  const [rules, setRules] = useState<RecurringExpense[] | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [tried, setTried] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  const reload = useCallback(async () => {
    if (!id) return;
    try {
      setRules(await listRecurring(id));
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
      setRules([]);
    }
  }, [id]);

  useFocusLoad(reload);

  if (!group || rules === null) {
    return (
      <LoadState
        loading={groupLoading || (Boolean(group) && rules === null)}
        error={groupError}
        onRetry={() => {
          void reloadGroup();
          void reload();
        }}
      />
    );
  }

  const r = t.expenses.recurring;
  const me = myMember(group, session?.user.id ?? null);
  const writer = canWrite(me?.role, isGuest) && !group.archived_at;
  const admin = isAdminRole(me?.role);
  const members = sortMembers(activeMembers(group)).filter((m) => m.role !== 'observer');
  const names = new Map(group.members.map((m) => [m.id, m.display_name]));

  const fixed = monthlyCommitment(rules, new Set(activeMembers(group).map((m) => m.id)), me?.id);
  const people = new Set(rules.filter((x) => x.active && x.frequency === 'monthly').flatMap((x) => x.members));
  if (me) people.delete(me.id);

  // Si el grupo ya acordó un reparto (70/30), un recurrente nuevo lo propone.
  const agreed = Object.fromEntries(members.map((m) => [m.id, m.default_basis_points ?? null]));
  const hasAgreed = members.reduce((sum, m) => sum + (m.default_basis_points ?? 0), 0) === 10000;

  function blank(): Form {
    const ids = members.map((m) => m.id);
    const split = hasAgreed ? 'percent' : 'equal';
    return {
      id: null,
      description: '',
      amount: '',
      payer: me?.id ?? members[0]?.id ?? null,
      members: ids,
      split,
      values: defaultValues(split, ids, { agreed }),
      frequency: 'monthly',
      startOn: formatDateEs(isoDate()),
      key: Crypto.randomUUID(),
    };
  }

  function fromRule(x: RecurringExpense): Form {
    const split = ruleSplit(x);
    const written = { equal: String, percent: formatBasisPoints, shares: String, exact: centsToInput }[split];
    return {
      id: x.id,
      description: x.description,
      amount: centsToInput(x.amount_cents),
      payer: members.some((m) => m.id === x.payer_member) ? x.payer_member : null,
      members: x.members.filter((m) => members.some((a) => a.id === m)),
      split,
      values: Object.fromEntries(x.members.map((m, i) => [m, x.weights ? written(x.weights[i]) : ''])),
      frequency: x.frequency,
      startOn: formatDateEs(x.anchor_on),
      key: Crypto.randomUUID(),
    };
  }

  /** «Ana 70 %, Bruno 30 %», «Ana 2 partes, Bruno 1 parte» o «Ana 6,00 €, Bruno 4,00 €». */
  function splitText(x: RecurringExpense): string | null {
    if (!x.weights) return null;
    const kind = ruleSplit(x);
    // En el orden del grupo, el mismo en todas las reglas.
    return group!.members
      .filter((m) => x.members.includes(m.id))
      .map(({ id: m }) => {
        const name = names.get(m) ?? '?';
        const w = x.weights![x.members.indexOf(m)];
        if (kind === 'shares') return r.parts(name, w);
        return `${name} ${kind === 'exact' ? money(w, group!.currency) : percentText(formatBasisPoints(w))}`;
      })
      .join(', ');
  }

  async function act(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ message: ok, tone: 'info' });
      await reload();
      return true;
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
      return false;
    } finally {
      setBusy(false);
    }
  }

  function renderForm(f: Form) {
    const cents = parseAmount(f.amount);
    const start = parseDateEs(f.startOn, new Date(), { allowFuture: true });
    // Las mismas cuentas y los mismos avisos que al apuntar un gasto.
    const result = computeDraft(
      {
        description: f.description,
        amount: f.amount,
        category: null,
        payerId: f.payer,
        kind: f.split,
        participants: f.members,
        values: f.values,
      },
      group!.currency,
    );
    const badSplit = Boolean(cents && cents > 0 && f.members.length && result.error);
    const errors = {
      description: !f.description.trim() ? r.errors.description : null,
      amount: cents === null || cents <= 0 ? r.errors.amount : null,
      members: f.members.length === 0 ? r.errors.members : null,
      date: !start ? r.errors.date : null,
    };
    const valid = !errors.description && !errors.amount && !errors.members && !errors.date && !result.error && f.payer;
    const set = (patch: Partial<Form>) => setForm({ ...f, ...patch });
    const parts = result.split;

    async function save() {
      setTried(true);
      if (!valid) return;
      const old = rules?.find((x) => x.id === f.id);
      // Quien queda a cero no entra en la regla: el servidor pide pesos mayores que cero.
      const weighed = result.shares
        .map((x) => ({ id: x.member_id, weight: (f.split === 'exact' ? x.amount_cents : x.weight) ?? 0 }))
        .filter((x) => x.weight > 0);
      const done = await act(async () => {
        await saveRecurring({
          groupId: group!.id,
          id: f.id,
          description: f.description.trim(),
          amountCents: cents!,
          payerMember: f.payer!,
          members: weighed.map((x) => x.id),
          split: f.split,
          weights: f.split === 'equal' ? null : weighed.map((x) => x.weight),
          frequency: f.frequency,
          startOn: start!,
          category: old?.category ?? null,
          clientKey: f.key,
        });
        // Se había parado sola porque faltaba quien pagaba: con otra persona, vuelve a andar.
        if (old && stoppedBy(old, group!.members) === 'payer') await pauseRecurring(old.id, true);
      }, r.saved);
      if (done) {
        setForm(null);
        setTried(false);
      }
    }

    return (
      <Section inset>
        <TextField
          label={r.description}
          value={f.description}
          onChangeText={(description) => set({ description })}
          maxLength={120}
          error={tried ? errors.description : null}
        />
        <TextField
          label={r.amount}
          value={f.amount}
          onChangeText={(amount) => set({ amount })}
          keyboardType="decimal-pad"
          inputMode="decimal"
          error={tried || f.amount ? errors.amount : null}
        />
        <ChipGroup
          label={r.payer}
          options={members.map((m) => ({ value: m.id, label: m.display_name }))}
          value={f.payer ?? ''}
          onChange={(payer) => set({ payer })}
        />
        <Text variant="caption" tone="muted">
          {r.members}
        </Text>
        {members.map((m) => (
          <Checkbox
            key={m.id}
            label={m.display_name}
            checked={f.members.includes(m.id)}
            onChange={(on) => {
              const ids = members.map((x) => x.id).filter((x) => (x === m.id ? on : f.members.includes(x)));
              set({ members: ids, values: defaultValues(f.split, ids, { total: cents, agreed }) });
            }}
          />
        ))}
        {tried && errors.members ? <Text tone="danger">{errors.members}</Text> : null}
        <ChipGroup
          label={r.split}
          options={KINDS.map((v) => ({ value: v, label: t.expenses.splitKinds[v] }))}
          value={f.split}
          onChange={(split) => set({ split, values: defaultValues(split, f.members, { total: cents, agreed }) })}
        />
        {f.split !== 'equal'
          ? members
              .filter((m) => f.members.includes(m.id))
              .map((m) => (
                <TextField
                  key={m.id}
                  label={r.valueOf[f.split as Exclude<SplitKind, 'equal'>](m.display_name)}
                  value={f.values[m.id] ?? ''}
                  onChangeText={(v) => set({ values: { ...f.values, [m.id]: v } })}
                  keyboardType="decimal-pad"
                  inputMode="decimal"
                />
              ))
          : null}
        {badSplit ? <Text tone="danger">{result.error}</Text> : null}
        {parts ? (
          <Text variant="caption" tone="muted">
            {members
              .filter((m) => f.members.includes(m.id))
              .map((m) => `${m.display_name} ${formatCents(parts[m.id] ?? 0, group!.currency)}`)
              .join(' · ')}
          </Text>
        ) : null}
        <ChipGroup
          label={r.frequency}
          options={FREQS.map((v) => ({ value: v, label: r.freq[v] }))}
          value={f.frequency}
          onChange={(frequency) => set({ frequency })}
        />
        <TextField
          label={r.startOn}
          value={f.startOn}
          onChangeText={(startOn) => set({ startOn })}
          inputMode="numeric"
          error={tried ? errors.date : null}
        />
        <Text variant="caption" tone="muted">
          {r.startHint}
        </Text>
        <View style={styles.row}>
          <Button
            label={r.cancel}
            variant="ghost"
            style={styles.flex}
            onPress={() => {
              setForm(null);
              setTried(false);
            }}
          />
          <Button label={r.save} style={styles.flex} loading={busy} onPress={() => void save()} />
        </View>
      </Section>
    );
  }

  return (
    <Screen title={r.title} dock={writer && !form ? <Button label={r.add} onPress={() => setForm(blank())} /> : null}>
      <Stack.Screen options={{ title: r.title }} />
      <Text variant="display" accessibilityRole="header">
        {r.title}
      </Text>
      {/* Lo que ya sabes que llegará cada mes, con el corte en tu parte exacta. */}
      {!form && fixed.total > 0 ? (
        <DuoCircle
          currency={group.currency}
          fraction={shareFraction(fixed.mine, fixed.total)}
          top={{ label: r.monthlyMine, cents: fixed.mine }}
          bottom={{ label: t.circle.rest(people.size), cents: fixed.total - fixed.mine }}
        />
      ) : null}
      <Text tone="muted">{r.intro}</Text>
      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}

      {form ? renderForm(form) : null}

      {rules.length === 0 ? <Text tone="muted">{r.empty}</Text> : null}
      {rules.map((x) => {
        const mine = x.created_by === session?.user.id;
        const canEdit = writer && (mine || admin);
        const stopped = stoppedBy(x, group.members);
        return (
          <Section inset key={x.id}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text variant="bodyStrong">{x.description}</Text>
                <Text variant="caption" tone="muted">
                  {[
                    r.freq[x.frequency],
                    r.paidBy(names.get(x.payer_member) ?? '?'),
                    splitText(x),
                    x.active ? r.next(formatDateEs(x.next_on)) : r.paused,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <Amount cents={x.amount_cents} currency={group.currency} />
            </View>
            {stopped ? (
              <Notice
                tone="info"
                message={stopped === 'payer' ? r.stopped.payer(names.get(x.payer_member) ?? '?') : r.stopped.creator}
              />
            ) : null}
            {canEdit && removing !== x.id ? (
              <View style={styles.row}>
                <Button label={r.edit} variant="secondary" style={styles.flex} onPress={() => setForm(fromRule(x))} />
                {stopped ? null : (
                  <Button
                    label={x.active ? r.pause : r.resume}
                    variant="ghost"
                    style={styles.flex}
                    disabled={busy}
                    onPress={() => void act(() => pauseRecurring(x.id, !x.active), r.saved)}
                  />
                )}
                <Button label={r.remove} variant="ghost" style={styles.flex} onPress={() => setRemoving(x.id)} />
              </View>
            ) : null}
            {!x.active && !stopped && canEdit ? (
              <Text variant="caption" tone="muted">
                {r.resumeHint}
              </Text>
            ) : null}
            {removing === x.id ? (
              <View style={styles.gap}>
                <Text tone="muted">{r.removeConfirm}</Text>
                <View style={styles.row}>
                  <Button label={r.cancel} variant="ghost" style={styles.flex} onPress={() => setRemoving(null)} />
                  <Button
                    label={r.remove}
                    variant="danger"
                    style={styles.flex}
                    loading={busy}
                    onPress={() =>
                      void act(async () => {
                        await deleteRecurring(x.id);
                        setRemoving(null);
                      }, r.removed)
                    }
                  />
                </View>
              </View>
            ) : null}
          </Section>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
});
