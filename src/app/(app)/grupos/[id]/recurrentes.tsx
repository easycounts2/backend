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
import { formatDateEs, isoDate, parseDateEs } from '@/features/expenses/rules';
import { monthlyCommitment } from '@/features/expenses/summaries';
import type { Recurrence, RecurringExpense } from '@/features/expenses/types';
import { useGroup } from '@/features/groups/hooks';
import { activeMembers, canWrite, isAdminRole, myMember, sortMembers } from '@/features/groups/rules';
import { DuoCircle, shareFraction } from '@/components/brand';
import { LoadState } from '@/components/LoadState';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';
import { useFocusLoad } from '@/lib/useFocusLoad';

interface Form {
  id: string | null;
  description: string;
  amount: string;
  payer: string | null;
  members: string[];
  frequency: Recurrence;
  startOn: string;
  /** Clave del alta: la misma en cada reintento para que el servidor no duplique la regla. */
  key: string;
}

const FREQS: readonly Recurrence[] = ['monthly', 'weekly', 'yearly'];

export default function RecurringScreen() {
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

  function blank(): Form {
    return {
      id: null,
      description: '',
      amount: '',
      payer: me?.id ?? members[0]?.id ?? null,
      members: members.map((m) => m.id),
      frequency: 'monthly',
      startOn: formatDateEs(isoDate()),
      key: Crypto.randomUUID(),
    };
  }

  function fromRule(x: RecurringExpense): Form {
    return {
      id: x.id,
      description: x.description,
      amount: centsToInput(x.amount_cents),
      payer: x.payer_member,
      members: x.members.filter((m) => members.some((a) => a.id === m)),
      frequency: x.frequency,
      startOn: formatDateEs(x.anchor_on),
      key: Crypto.randomUUID(),
    };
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
    const errors = {
      description: !f.description.trim() ? r.errors.description : null,
      amount: cents === null || cents <= 0 ? r.errors.amount : null,
      members: f.members.length === 0 ? r.errors.members : null,
      date: !start ? r.errors.date : null,
    };
    const valid = !errors.description && !errors.amount && !errors.members && !errors.date && f.payer;
    const set = (patch: Partial<Form>) => setForm({ ...f, ...patch });
    const perHead = cents && f.members.length ? Math.floor(cents / f.members.length) : null;

    async function save() {
      setTried(true);
      if (!valid) return;
      const done = await act(
        () =>
          saveRecurring({
            groupId: group!.id,
            id: f.id,
            description: f.description.trim(),
            amountCents: cents!,
            payerMember: f.payer!,
            members: f.members,
            frequency: f.frequency,
            startOn: start!,
            category: null,
            clientKey: f.key,
          }),
        r.saved,
      );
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
            onChange={(on) => set({ members: on ? [...f.members, m.id] : f.members.filter((x) => x !== m.id) })}
          />
        ))}
        {tried && errors.members ? <Text tone="danger">{errors.members}</Text> : null}
        {perHead !== null ? (
          <Text variant="caption" tone="muted">
            ≈ {formatCents(perHead, group!.currency)}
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
        return (
          <Section inset key={x.id}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text variant="bodyStrong">{x.description}</Text>
                <Text variant="caption" tone="muted">
                  {[
                    r.freq[x.frequency],
                    r.paidBy(names.get(x.payer_member) ?? '?'),
                    x.active ? r.next(formatDateEs(x.next_on)) : r.paused,
                  ].join(' · ')}
                </Text>
              </View>
              <Amount cents={x.amount_cents} currency={group.currency} />
            </View>
            {canEdit && removing !== x.id ? (
              <View style={styles.row}>
                <Button label={r.edit} variant="secondary" style={styles.flex} onPress={() => setForm(fromRule(x))} />
                <Button
                  label={x.active ? r.pause : r.resume}
                  variant="ghost"
                  style={styles.flex}
                  disabled={busy}
                  onPress={() => void act(() => pauseRecurring(x.id, !x.active), r.saved)}
                />
                <Button label={r.remove} variant="ghost" style={styles.flex} onPress={() => setRemoving(x.id)} />
              </View>
            ) : null}
            {!x.active && canEdit ? (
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
