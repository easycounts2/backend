import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Fragment, useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ExpenseRow } from '@/components/ExpenseRow';
import { LoadState } from '@/components/LoadState';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Button, ChipGroup, Notice, Rule, Screen, Section, SkeletonList, Text, TextField } from '@/components/ui';
import { CATEGORY_IDS, categoryLabel, type CategoryId } from '@/features/expenses/categories';
import { type ExpenseFilter, findExpenses, monthsOf, NO_FILTER } from '@/features/expenses/find';
import { openExpense } from '@/features/expenses/entry';
import { useLedger } from '@/features/expenses/hooks';
import { needsMyDecision } from '@/features/expenses/rules';
import type { Expense, ExpenseStatus } from '@/features/expenses/types';
import { useGroup } from '@/features/groups/hooks';
import { canWrite, myMember, sortMembers } from '@/features/groups/rules';
import { monthTitle } from '@/features/planning/format';
import { parseAmount } from '@/domain';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useMoney } from '@/lib/discreet';
import { space } from '@/theme';

const STEP = 60;
const STATUSES: readonly ExpenseStatus[] = ['accepted', 'pending', 'rejected', 'disputed'];

/** Buscar entre los gastos del grupo. Lo que se elige se suma: persona y mes, por ejemplo. */
export default function FindExpenses() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, isGuest } = useAuth();
  const { data: group, loading, error, reload } = useGroup(id);
  const ledger = useLedger(id, { glance: true });
  const money = useMoney();
  const [filter, setFilter] = useState<ExpenseFilter>(NO_FILTER);
  const [more, setMore] = useState(false);
  const [shown, setShown] = useState(STEP);
  const asked = useDeferredValue(filter);
  const { expenses } = ledger.data;
  const found = useMemo(() => findExpenses(expenses, asked), [expenses, asked]);
  const months = useMemo(() => monthsOf(expenses), [expenses]);

  if (!group) return <LoadState loading={loading} error={error} onRetry={() => void reload()} />;

  const f = t.expenses.find;
  const me = myMember(group, session?.user.id ?? null);
  const names = new Map(group.members.map((m) => [m.id, m.display_name]));
  const set = (patch: Partial<ExpenseFilter>) => {
    setFilter({ ...filter, ...patch });
    setShown(STEP);
  };
  // Solo lo que hay: una categoría sin gastos sería un filtro que no lleva a nada.
  const used = new Set(expenses.map((e) => e.category ?? 'otros'));
  const present = new Set(expenses.map((e) => e.status));
  const people = sortMembers(group.members).filter((m) =>
    expenses.some((e) => [...e.payers, ...e.shares].some((p) => p.member_id === m.id)),
  );
  const chosen = [filter.person, filter.category, filter.status, filter.month].filter(Boolean).length;
  const total = found.reduce((sum, e) => sum + (e.status === 'rejected' ? 0 : e.amount_cents), 0);
  const any = { value: '', label: f.any };
  // Buscar algo que no está suele querer decir que falta por apuntar.
  const typed = asked.text.trim();
  const cents = parseAmount(typed);
  const missing = !found.length && typed && canWrite(me?.role, isGuest) && !group.archived_at;
  const latest = found.length ? [] : findExpenses(expenses, NO_FILTER).slice(0, 3);
  const row = (e: Expense) => (
    <Fragment key={e.id}>
      <ExpenseRow
        expense={e}
        payerName={names.get(e.payers[0]?.member_id ?? '') ?? '?'}
        paidByMe={!!me && e.payers[0]?.member_id === me.id}
        needsMe={needsMyDecision(e, me?.id)}
        place={monthTitle(`${e.spent_at.slice(0, 7)}-01`)}
        onPress={() =>
          router.push({
            pathname: '/grupos/[id]/gasto/[expenseId]',
            params: { id: group.id, expenseId: e.id },
          })
        }
      />
      <Rule />
    </Fragment>
  );

  return (
    <Screen title={f.title}>
      <Stack.Screen options={{ title: f.title }} />
      <OfflineNotice since={ledger.offlineSince} />
      <Text variant="display" accessibilityRole="header">
        {f.title}
      </Text>
      <TextField
        label={f.label}
        placeholder={f.placeholder}
        value={filter.text}
        onChangeText={(text) => set({ text })}
        inputMode="search"
        autoCorrect={false}
        returnKeyType="search"
      />
      <View style={styles.row}>
        <Button
          label={more ? f.less : f.more(chosen)}
          variant="secondary"
          style={styles.flex}
          onPress={() => setMore(!more)}
        />
        {chosen || filter.text ? (
          <Button label={f.clear} variant="ghost" style={styles.flex} onPress={() => set(NO_FILTER)} />
        ) : null}
      </View>
      {more ? (
        <View style={styles.filters}>
          <ChipGroup
            label={f.person}
            options={[
              any,
              ...people.map((m) => ({ value: m.id, label: m.id === me?.id ? t.groups.you : m.display_name })),
            ]}
            value={filter.person ?? ''}
            onChange={(v) => set({ person: v || null })}
          />
          <ChipGroup
            label={f.month}
            options={[any, ...months.map((m) => ({ value: m, label: monthTitle(`${m}-01`) }))]}
            value={filter.month ?? ''}
            onChange={(v) => set({ month: v || null })}
          />
          <ChipGroup
            label={f.category}
            options={[
              any,
              ...CATEGORY_IDS.filter((c) => used.has(c)).map((c) => ({ value: c as string, label: categoryLabel(c) })),
            ]}
            value={filter.category ?? ''}
            onChange={(v) => set({ category: (v || null) as CategoryId | null })}
          />
          <ChipGroup
            label={f.status}
            options={[
              any,
              ...STATUSES.filter((s) => present.has(s)).map((s) => ({
                value: s as string,
                label: t.expenses.status[s],
              })),
            ]}
            value={filter.status ?? ''}
            onChange={(v) => set({ status: (v || null) as ExpenseStatus | null })}
          />
        </View>
      ) : null}
      <Notice message={ledger.error} />
      {ledger.error ? <Button label={t.common.retry} variant="ghost" onPress={() => void ledger.reload()} /> : null}

      {ledger.loading && !expenses.length ? (
        <SkeletonList rows={4} />
      ) : ledger.error && !expenses.length ? null : (
        <View>
          <View accessibilityLiveRegion="polite">
            <Text variant="bodyStrong">
              {found.length
                ? f.count(
                    found.length,
                    money(total, group.currency),
                    found.some((e) => e.status === 'rejected'),
                  )
                : f.none}
            </Text>
          </View>
          {missing ? (
            <View style={styles.missing}>
              <Text tone="muted">{f.missing}</Text>
              <Button
                label={cents ? f.addAmount(money(cents, group.currency)) : f.add(typed)}
                onPress={() =>
                  openExpense(group.id, 'search', cents ? { amount: typed } : { description: typed.slice(0, 120) })
                }
              />
            </View>
          ) : null}
          {latest.length ? <Section label={f.latest}>{latest.map(row)}</Section> : null}
          {found.slice(0, shown).map(row)}
          {found.length > shown ? (
            <Button label={t.expenses.list.seeMore} variant="ghost" onPress={() => setShown(shown + STEP)} />
          ) : null}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
  filters: { gap: space.lg },
  missing: { gap: space.md, paddingVertical: space.lg },
});
