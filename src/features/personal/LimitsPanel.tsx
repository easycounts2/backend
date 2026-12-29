import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, ChipGroup, Columns, Notice, Rule, Section, Text, TextField } from '@/components/ui';
import { centsToInput, parseAmount } from '@/domain';
import { CATEGORY_IDS, categoryLabel } from '@/features/expenses/categories';
import { t } from '@/i18n';
import { useDiscreet } from '@/lib/discreet';
import { space, useTheme } from '@/theme';

import { saveLimit } from './api';
import { type Money, Track } from './parts';
import type { MonthView } from './rules';
import type { Limit } from './types';
import { useAct } from './useAct';

interface Form {
  category: string;
  amount: string;
  /** Desde «otra categoría»: se elige cuál. */
  pick: boolean;
}

export function LimitsPanel({
  view,
  limits,
  money,
  reload,
}: {
  view: MonthView;
  limits: Limit[];
  money: Money;
  reload: () => Promise<unknown>;
}) {
  const l = t.personal.limits;
  const { colors } = useTheme();
  const { hidden } = useDiscreet();
  const [form, setForm] = useState<Form | null>(null);
  const { act, busy, error, clear } = useAct(reload);
  const show = (cents: number) => money(cents, view.currency);
  const mine = limits.filter((x) => x.currency === view.currency);
  const limitOf = new Map(mine.map((x) => [x.category, x.amount_cents]));
  const rows = [
    ...view.byCategory,
    ...mine
      .filter((x) => !view.byCategory.some((c) => c.category === x.category))
      .map((x) => ({ category: x.category, cents: 0 })),
  ];
  const biggest = Math.max(1, ...view.byCategory.map((c) => c.cents));
  const free = CATEGORY_IDS.filter((c) => !rows.some((r) => r.category === c));
  const cents = form ? parseAmount(form.amount) : null;
  const start = (next: Form) => {
    clear();
    setForm(next);
  };
  const store = async (category: string, value: number | null, before: number | null) => {
    const ok = await act([category, value], () => saveLimit(category, view.currency, value), {
      message: value === null ? l.removed : l.saved,
      undo: value === null ? () => saveLimit(category, view.currency, before) : undefined,
    });
    if (ok) setForm(null);
  };

  const editor = form ? (
    <View style={styles.form}>
      <Notice message={error} />
      {form.pick ? (
        <ChipGroup
          label={l.category}
          options={free.map((c) => ({ value: c as string, label: categoryLabel(c) }))}
          value={form.category}
          onChange={(category) => setForm({ ...form, category })}
        />
      ) : null}
      <TextField
        label={l.amount(categoryLabel(form.category).toLowerCase())}
        value={form.amount}
        onChangeText={(amount) => setForm({ ...form, amount })}
        keyboardType="decimal-pad"
        placeholder={centsToInput(0)}
        autoFocus={!form.pick}
        error={form.amount.trim() && !(cents && cents > 0) ? t.personal.form.amountInvalid : null}
      />
      <Button
        label={t.personal.form.save}
        loading={busy}
        disabled={!(cents && cents > 0)}
        onPress={() => void store(form.category, cents, null)}
      />
      {limitOf.has(form.category) ? (
        <Button
          label={l.remove}
          variant="secondary"
          disabled={busy}
          onPress={() => void store(form.category, null, limitOf.get(form.category)!)}
        />
      ) : null}
      <Button label={t.personal.cancel} variant="ghost" disabled={busy} onPress={() => setForm(null)} />
    </View>
  ) : null;

  return (
    <Columns
      lead={
        <View style={styles.words}>
          <Text variant="display" accessibilityRole="header">
            {l.title}
          </Text>
          <Text tone="muted">{rows.length ? l.hint : l.none}</Text>
        </View>
      }>
      {rows.length ? (
        <Section>
          {rows.map(({ category, cents: spent }) => {
            const name = categoryLabel(category);
            const limit = limitOf.get(category);
            const ratio = limit ? spent / limit : spent / biggest;
            const state = !limit
              ? null
              : spent > limit
                ? l.over(show(spent - limit))
                : spent === limit
                  ? l.at
                  : l.left(show(limit - spent));
            const amount = limit ? l.of(show(spent), show(limit)) : show(spent);
            return (
              <View key={category}>
                <View style={styles.row}>
                  <View style={styles.head}>
                    <Text variant="bodyStrong" style={styles.flex}>
                      {name}
                    </Text>
                    <Text variant="amount">{amount}</Text>
                  </View>
                  <Track
                    ratio={ratio}
                    // Pasarse no es un error: se dice con palabras y con el azul más firme, nunca en rojo.
                    color={limit ? (spent > limit ? colors.ring : colors.bar) : colors.barSoft}
                    label={[name, amount, state].filter(Boolean).join(', ')}
                    hidden={hidden}
                  />
                  {form && !form.pick && form.category === category ? (
                    editor
                  ) : (
                    <View style={styles.foot}>
                      <Text variant="caption" tone="muted" style={styles.flex}>
                        {state ?? l.noLimit}
                      </Text>
                      <Button
                        label={limit ? t.personal.goals.edit : l.set}
                        accessibilityLabel={limit ? l.editFor(name) : l.setFor(name)}
                        variant="ghost"
                        disabled={busy}
                        style={styles.small}
                        onPress={() => start({ category, amount: limit ? centsToInput(limit) : '', pick: false })}
                      />
                    </View>
                  )}
                </View>
                <Rule />
              </View>
            );
          })}
        </Section>
      ) : null}
      {form?.pick ? (
        editor
      ) : free.length ? (
        <Button
          label={rows.length ? l.add : l.set}
          variant="secondary"
          disabled={busy}
          onPress={() => start({ category: free[0], amount: '', pick: true })}
        />
      ) : null}
    </Columns>
  );
}

const styles = StyleSheet.create({
  words: { gap: space.sm },
  flex: { flex: 1 },
  form: { gap: space.md, paddingVertical: space.md },
  row: { gap: space.sm, paddingTop: space.lg, paddingBottom: space.xs },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  foot: { flexDirection: 'row', alignItems: 'center' },
  small: { paddingHorizontal: 0, minWidth: 72, alignItems: 'flex-end' },
});
