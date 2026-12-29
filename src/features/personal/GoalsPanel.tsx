import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Columns, Notice, Text, TextField } from '@/components/ui';
import { centsToInput, parseAmount } from '@/domain';
import { formatDateEs, parseDateEs } from '@/features/expenses/rules';
import { goalPercent } from '@/features/home/month';
import { whole } from '@/features/home/words';
import { percentText, t } from '@/i18n';
import { useDiscreet } from '@/lib/discreet';
import { radius, space, useTheme } from '@/theme';

import { removeMyGoal, saveMyGoal, setAside } from './api';
import { type Money, Track } from './parts';
import { pace } from './rules';
import type { MyGoal } from './types';
import { useAct } from './useAct';

interface Form {
  kind: 'goal' | 'put' | 'out';
  id: string | null;
  name: string;
  amount: string;
  by: string;
}

export function GoalsPanel({
  goals,
  currency,
  today,
  money,
  reload,
}: {
  goals: MyGoal[];
  currency: string;
  today: string;
  money: Money;
  reload: () => Promise<unknown>;
}) {
  const g = t.personal.goals;
  const { colors } = useTheme();
  const { hidden } = useDiscreet();
  const [form, setForm] = useState<Form | null>(null);
  const { act, busy, error, clear } = useAct(reload);
  const show = (cents: number) => whole(money(cents, currency));
  const list = goals.filter((x) => !x.archived && x.currency === currency);
  const current = list.find((x) => x.id === form?.id);
  const cents = form ? parseAmount(form.amount) : null;
  const by = form?.by.trim() ? parseDateEs(form.by, undefined, { allowFuture: true }) : null;
  // Una fecha que ya estaba y ha pasado no impide cambiar lo demás.
  const badDate = Boolean(form?.by.trim() && (!by || (by < today && by !== current?.by_date)));
  const tooMuch = form?.kind === 'out' && cents !== null && current ? cents > current.saved_cents : false;
  const valid = Boolean(
    form && cents && cents > 0 && !tooMuch && (form.kind !== 'goal' || (form.name.trim() && !badDate)),
  );
  const start = (kind: Form['kind'], goal?: MyGoal) => () => {
    clear();
    setForm({
      kind,
      id: goal?.id ?? null,
      name: goal?.name ?? '',
      amount: kind === 'goal' && goal ? centsToInput(goal.target_cents) : '',
      by: kind === 'goal' && goal?.by_date ? formatDateEs(goal.by_date) : '',
    });
  };
  const send = async () => {
    if (!form || !valid || !cents) return;
    const ok = await act(
      form,
      (key) =>
        form.kind === 'goal'
          ? saveMyGoal({ name: form.name.trim(), cents, by, currency }, form.id, key)
          : setAside(form.id!, form.kind === 'out' ? -cents : cents, today, key),
      { message: g.saved },
    );
    if (ok) setForm(null);
  };

  const drop = async (id: string) => {
    const ok = await act(['quitar', id], () => removeMyGoal(id), {
      message: g.removed,
      undo: () => removeMyGoal(id, true),
    });
    if (ok) setForm(null);
  };

  const editor = form ? (
    <View style={styles.form}>
      <Notice message={error} />
      {form.kind === 'goal' ? (
        <TextField
          label={g.name}
          placeholder={g.namePlaceholder}
          value={form.name}
          onChangeText={(name) => setForm({ ...form, name })}
          maxLength={40}
          autoFocus
        />
      ) : null}
      <TextField
        label={form.kind === 'goal' ? g.target : g.amount}
        value={form.amount}
        onChangeText={(amount) => setForm({ ...form, amount })}
        keyboardType="decimal-pad"
        placeholder={centsToInput(0)}
        autoFocus={form.kind !== 'goal'}
        error={form.amount.trim() && !(cents && cents > 0) ? t.personal.form.amountInvalid : tooMuch ? g.tooMuch : null}
        onSubmitEditing={() => void send()}
      />
      {form.kind === 'goal' ? (
        <TextField
          label={g.by}
          placeholder={t.personal.form.datePlaceholder}
          value={form.by}
          onChangeText={(v) => setForm({ ...form, by: v })}
          error={badDate && form.by.trim().length >= 8 ? g.byInvalid : null}
        />
      ) : null}
      <Button
        label={form.kind === 'goal' ? g.save : form.kind === 'put' ? g.put : g.out}
        loading={busy}
        disabled={!valid}
        onPress={() => void send()}
      />
      {form.kind === 'goal' && current ? (
        <Button label={g.remove} variant="secondary" disabled={busy} onPress={() => void drop(current.id)} />
      ) : null}
      <Button label={t.personal.cancel} variant="ghost" disabled={busy} onPress={() => setForm(null)} />
    </View>
  ) : null;

  return (
    <Columns
      lead={
        <>
          <View style={styles.words}>
            <Text variant="display" accessibilityRole="header">
              {t.personal.tabs.goals}
            </Text>
            <Text tone="muted">{list.length ? g.hint : g.none}</Text>
          </View>
          {form && !form.id ? (
            editor
          ) : (
            <Button label={g.add} variant="secondary" disabled={busy} onPress={start('goal')} />
          )}
        </>
      }>
      {list.map((goal) => {
        const pct = goalPercent(goal.saved_cents, goal.target_cents);
        const done = goal.saved_cents >= goal.target_cents;
        const monthly = pace(goal, today);
        const progress = g.progress(show(goal.saved_cents), show(goal.target_cents));
        const day = goal.by_date ? formatDateEs(goal.by_date) : '';
        return (
          <View key={goal.id} style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.spread}>
              <Text variant="heading" style={styles.flex} accessibilityRole="header">
                {goal.name}
              </Text>
              <Text variant="heading">{hidden ? '' : percentText(pct)}</Text>
            </View>
            <Track
              ratio={pct / 100}
              color={colors.bar}
              label={`${goal.name}, ${progress}`}
              hidden={hidden}
              height={14}
            />
            <View style={styles.spread}>
              <Text variant="amount" style={styles.flex}>
                {progress}
              </Text>
              <Text variant="caption" tone="muted">
                {done ? g.done : g.left(show(goal.target_cents - goal.saved_cents))}
              </Text>
            </View>
            {monthly !== null ? (
              <Text variant="caption" tone="muted">
                {g.pace(show(monthly), day)}
              </Text>
            ) : !done && goal.by_date ? (
              <Text variant="caption" tone="muted">
                {g.late(day)}
              </Text>
            ) : null}
            {form?.id === goal.id ? (
              editor
            ) : (
              <View style={styles.buttons}>
                <Button
                  label={g.put}
                  variant="secondary"
                  style={styles.grow}
                  disabled={busy}
                  onPress={start('put', goal)}
                />
                {goal.saved_cents ? (
                  <Button
                    label={g.out}
                    variant="ghost"
                    style={styles.tight}
                    disabled={busy}
                    onPress={start('out', goal)}
                  />
                ) : null}
                <Button
                  label={g.edit}
                  variant="ghost"
                  style={styles.tight}
                  disabled={busy}
                  onPress={start('goal', goal)}
                />
              </View>
            )}
          </View>
        );
      })}
    </Columns>
  );
}

const styles = StyleSheet.create({
  words: { gap: space.sm },
  flex: { flex: 1 },
  form: { gap: space.md, paddingTop: space.sm },
  box: { borderWidth: 1, borderRadius: radius.card, padding: space.lg, gap: space.md },
  spread: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  // En 320 px «Apartar» ocupa su fila y los otros dos bajan.
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  grow: { flexGrow: 1, minWidth: 112 },
  tight: { paddingHorizontal: space.md },
});
