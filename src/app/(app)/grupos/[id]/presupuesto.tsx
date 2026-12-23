import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { BarFill, Button, Section, ChipGroup, Notice, Screen, Text, TextField } from '@/components/ui';
import { centsToInput, formatCents, parseAmount } from '@/domain';
import { expenseErrorMessage } from '@/features/expenses/api';
import { CATEGORY_IDS, categoryLabel } from '@/features/expenses/categories';
import { useLedger } from '@/features/expenses/hooks';
import { isoDate } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { activeMembers, canWrite, isAdminRole, myMember, sortMembers } from '@/features/groups/rules';
import {
  archiveChild,
  closeMonth,
  listBudgets,
  listChildren,
  listClosings,
  listPresetRows,
  saveBudget,
  saveChild,
  savePreset,
  verifyClosing,
} from '@/features/planning/api';
import {
  budgetProgress,
  closableMonths,
  groupPresets,
  monthOf,
  parsePercent,
  presetTotal,
  shortHash,
} from '@/features/planning/rules';
import { BudgetCircle } from '@/features/planning/BudgetCircle';
import { monthLabel } from '@/features/planning/format';
import type { Budget, Child, MonthClosing, SplitPreset } from '@/features/planning/types';
import { formatBasisPoints } from '@/features/expenses/draft';
import { percentText, t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { radius, space, useTheme } from '@/theme';
import { useFocusLoad } from '@/lib/useFocusLoad';

const ANY = 'any';
const TOTAL = 'total';

interface Data {
  children: Child[];
  presets: SplitPreset[];
  budgets: Budget[];
  closings: MonthClosing[];
}

interface PresetForm {
  category: string;
  child: string;
  values: Record<string, string>;
}

/** Hijos, reparto pactado por categoría o hijo, presupuesto mensual y cierre de mes con huella. */
export default function GroupPlanning() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, isGuest } = useAuth();
  const { colors } = useTheme();
  const money = useMoney();
  const { hidden } = useDiscreet();
  const userId = session?.user.id ?? null;
  const { data: group, loading, error: groupError, reload: reloadGroup } = useGroup(id);
  const { data: ledger } = useLedger(id);
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [childName, setChildName] = useState('');
  const [presetForm, setPresetForm] = useState<PresetForm | null>(null);
  const [budgetForm, setBudgetForm] = useState<{ category: string; amount: string } | null>(null);
  const [verified, setVerified] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);
  const p = t.planning;

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setLoadError(null);
      const [children, rows, budgets, closings] = await Promise.all([
        listChildren(id),
        listPresetRows(id),
        listBudgets(id),
        listClosings(id),
      ]);
      setData({ children, presets: groupPresets(rows), budgets, closings });
    } catch (e) {
      setLoadError(expenseErrorMessage(e));
    }
  }, [id]);

  useFocusLoad(load);

  if (!group || data === null) {
    return (
      <LoadState
        loading={loading || (!loadError && data === null)}
        error={groupError ?? loadError}
        onRetry={() => {
          void reloadGroup();
          void load();
        }}
      />
    );
  }

  const me = myMember(group, userId);
  const open = !group.archived_at;
  const admin = isAdminRole(me?.role) && open;
  const writer = canWrite(me?.role, isGuest) && open;
  const members = sortMembers(activeMembers(group));
  const nameOf = (memberId: string) => group.members.find((m) => m.id === memberId)?.display_name ?? '—';
  const activeChildren = data.children.filter((c) => !c.archived_at);
  const childName_ = (childId: string | null) => data.children.find((c) => c.id === childId)?.name ?? '';
  const currency = group.currency;
  const today = isoDate();
  const progress = budgetProgress(data.budgets, ledger.expenses, monthOf(today));
  const whole = progress.find((r) => r.budget.category === null);
  const toClose = closableMonths(
    ledger.expenses,
    data.closings.map((c) => c.month),
    today,
  );

  async function act(key: string, fn: () => Promise<unknown>, done: string, after?: () => void) {
    setBusy(key);
    setNotice(null);
    try {
      await fn();
      after?.();
      setNotice({ message: done, tone: 'info' });
      await load();
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  const parts = (values: Record<string, number>) =>
    Object.entries(values)
      .map(([mid, bp]) => `${nameOf(mid)} ${percentText(formatBasisPoints(bp))}`)
      .join(' · ');
  const target = (preset: { category: string | null; child_id: string | null }) =>
    [preset.category ? categoryLabel(preset.category) : null, preset.child_id ? childName_(preset.child_id) : null]
      .filter(Boolean)
      .join(' · ');

  // Formulario de reparto pactado
  const formBp = presetForm
    ? Object.fromEntries(members.map((m) => [m.id, parsePercent(presetForm.values[m.id] ?? '0') ?? NaN]))
    : {};
  const formValid = Object.values(formBp).every((v) => Number.isFinite(v));
  const formSum = formValid ? presetTotal(formBp) : NaN;
  const formTarget = presetForm && (presetForm.category !== ANY || presetForm.child !== ANY);
  const budgetCents = budgetForm ? parseAmount(budgetForm.amount) : null;

  const categoryOptions = [
    { value: ANY, label: p.any },
    ...CATEGORY_IDS.map((c) => ({ value: c as string, label: categoryLabel(c) })),
  ];

  return (
    <Screen title={p.title}>
      <Stack.Screen options={{ title: p.title }} />
      <Text variant="display" accessibilityRole="header">
        {p.title}
      </Text>
      <Text tone="muted">{p.intro}</Text>
      {!admin ? <Notice tone="info" message={p.adminOnly} /> : null}
      <Notice message={notice?.message} tone={notice?.tone} />

      {/* El presupuesto del grupo entero es el círculo; los de categoría, filas. */}
      {whole ? (
        <BudgetCircle spentCents={whole.spentCents} budgetCents={whole.budget.amount_cents} currency={currency} />
      ) : null}

      {/* ---------- Presupuesto ---------- */}
      <Section inset label={p.budgets.title}>
        <Text variant="caption" tone="muted">
          {p.budgets.hint}
        </Text>
        {progress.length === 0 ? <Text tone="muted">{p.budgets.none}</Text> : null}
        {progress.map((row) => {
          const pct = hidden ? 0 : Math.min(1, row.ratio);
          const barColor =
            row.level === 'over' ? colors.negative : row.level === 'near' ? colors.accent : colors.primary;
          return (
            <View key={row.budget.id} style={styles.gapSm}>
              <View style={styles.row}>
                <Text variant="bodyStrong" style={styles.flex}>
                  {row.budget.category ? categoryLabel(row.budget.category) : p.budgets.total}
                </Text>
                <Text
                  tone="muted"
                  variant="caption"
                  // Pasarse del presupuesto no es un error: tono cálido, nunca rojo (kit de marca).
                  style={row.level === 'over' ? { color: colors.negative } : undefined}>
                  {p.budgets.levels[row.level]}
                </Text>
              </View>
              {row === whole ? null : (
                <View
                  accessibilityRole="progressbar"
                  accessibilityValue={{ min: 0, max: 100, now: hidden ? 0 : Math.round(row.ratio * 100) }}
                  accessibilityLabel={p.budgets.progress(
                    money(row.spentCents, currency),
                    money(row.budget.amount_cents, currency),
                  )}
                  style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
                  <BarFill ratio={pct} color={barColor} />
                </View>
              )}
              <View>
                <Text variant="caption" tone="muted">
                  {p.budgets.thisMonth} ·{' '}
                  {p.budgets.progress(money(row.spentCents, currency), money(row.budget.amount_cents, currency))}
                </Text>
                {admin ? (
                  <View style={styles.actions}>
                    <Button
                      label={p.edit}
                      variant="ghost"
                      onPress={() =>
                        setBudgetForm({
                          category: row.budget.category ?? TOTAL,
                          amount: centsToInput(row.budget.amount_cents),
                        })
                      }
                    />
                    <Button
                      label={p.delete}
                      variant="ghost"
                      loading={busy === `budget-del-${row.budget.id}`}
                      onPress={() =>
                        void act(
                          `budget-del-${row.budget.id}`,
                          () => saveBudget(group.id, row.budget.category, null),
                          p.budgets.deleted,
                        )
                      }
                    />
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}
        {admin && !budgetForm ? (
          <Button
            label={p.budgets.add}
            variant="secondary"
            onPress={() => setBudgetForm({ category: TOTAL, amount: '' })}
          />
        ) : null}
        {admin && budgetForm ? (
          <View style={styles.gap}>
            <ChipGroup
              label={p.budgets.category}
              options={[
                { value: TOTAL, label: p.budgets.total },
                ...CATEGORY_IDS.map((c) => ({ value: c as string, label: categoryLabel(c) })),
              ]}
              value={budgetForm.category}
              onChange={(v) => setBudgetForm({ ...budgetForm, category: v })}
            />
            <TextField
              label={p.budgets.amount}
              value={budgetForm.amount}
              onChangeText={(v) => setBudgetForm({ ...budgetForm, amount: v })}
              keyboardType="decimal-pad"
              placeholder={centsToInput(0)}
              error={budgetForm.amount.trim() && !(budgetCents && budgetCents > 0) ? p.budgets.invalid : null}
            />
            <View style={styles.row}>
              <Button label={p.cancel} variant="ghost" style={styles.flex} onPress={() => setBudgetForm(null)} />
              <Button
                label={p.save}
                style={styles.flex}
                loading={busy === 'budget'}
                disabled={!(budgetCents && budgetCents > 0)}
                onPress={() =>
                  void act(
                    'budget',
                    () => saveBudget(group.id, budgetForm.category === TOTAL ? null : budgetForm.category, budgetCents),
                    p.budgets.saved,
                    () => setBudgetForm(null),
                  )
                }
              />
            </View>
          </View>
        ) : null}
      </Section>

      {/* ---------- Hijos ---------- */}
      <Section inset label={p.children.title}>
        <Text variant="caption" tone="muted">
          {p.children.hint}
        </Text>
        {activeChildren.length === 0 ? <Text tone="muted">{p.children.none}</Text> : null}
        {activeChildren.map((c) => (
          <View key={c.id} style={styles.row}>
            <Text style={styles.flex}>{c.name}</Text>
            {admin ? (
              <Button
                label={p.children.archive}
                variant="ghost"
                loading={busy === `child-${c.id}`}
                onPress={() => void act(`child-${c.id}`, () => archiveChild(c.id), p.children.archived)}
              />
            ) : null}
          </View>
        ))}
        {admin ? (
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField
                label={p.children.name}
                hideLabel
                placeholder={p.children.name}
                value={childName}
                onChangeText={setChildName}
                maxLength={40}
              />
            </View>
            <Button
              label={p.children.add}
              variant="secondary"
              loading={busy === 'child'}
              disabled={!childName.trim()}
              onPress={() =>
                void act(
                  'child',
                  () => saveChild(group.id, childName.trim()),
                  p.children.saved,
                  () => setChildName(''),
                )
              }
            />
          </View>
        ) : null}
      </Section>

      {/* ---------- Reparto pactado ---------- */}
      <Section inset label={p.presets.title}>
        <Text variant="caption" tone="muted">
          {p.presets.hint}
        </Text>
        {data.presets.length === 0 ? <Text tone="muted">{p.presets.none}</Text> : null}
        {data.presets.map((preset) => (
          <View key={`${preset.category}|${preset.child_id}`} style={styles.row}>
            <Text style={styles.flex}>{p.presets.summary(target(preset), parts(preset.values))}</Text>
            {admin ? (
              <>
                <Button
                  label={p.edit}
                  variant="ghost"
                  onPress={() =>
                    setPresetForm({
                      category: preset.category ?? ANY,
                      child: preset.child_id ?? ANY,
                      values: Object.fromEntries(
                        members.map((m) => [m.id, formatBasisPoints(preset.values[m.id] ?? 0)]),
                      ),
                    })
                  }
                />
                <Button
                  label={p.delete}
                  variant="ghost"
                  loading={busy === `preset-del-${preset.category}|${preset.child_id}`}
                  onPress={() =>
                    void act(
                      `preset-del-${preset.category}|${preset.child_id}`,
                      () => savePreset(group.id, preset.category, preset.child_id, {}),
                      p.presets.deleted,
                    )
                  }
                />
              </>
            ) : null}
          </View>
        ))}
        {admin && !presetForm ? (
          <Button
            label={p.presets.add}
            variant="secondary"
            onPress={() =>
              setPresetForm({
                category: ANY,
                child: activeChildren[0]?.id ?? ANY,
                values: Object.fromEntries(members.map((m) => [m.id, formatBasisPoints(m.default_basis_points ?? 0)])),
              })
            }
          />
        ) : null}
        {admin && presetForm ? (
          <View style={styles.gap}>
            <ChipGroup
              label={p.presets.category}
              options={categoryOptions}
              value={presetForm.category}
              onChange={(v) => setPresetForm({ ...presetForm, category: v })}
            />
            {activeChildren.length > 0 ? (
              <ChipGroup
                label={p.presets.child}
                options={[{ value: ANY, label: p.any }, ...activeChildren.map((c) => ({ value: c.id, label: c.name }))]}
                value={presetForm.child}
                onChange={(v) => setPresetForm({ ...presetForm, child: v })}
              />
            ) : null}
            {members.map((m) => (
              <View key={m.id} style={styles.row}>
                <Text style={styles.flex}>{m.display_name}</Text>
                <TextField
                  label={p.presets.percent(m.display_name)}
                  hideLabel
                  value={presetForm.values[m.id] ?? ''}
                  onChangeText={(v) => setPresetForm({ ...presetForm, values: { ...presetForm.values, [m.id]: v } })}
                  keyboardType="decimal-pad"
                  style={styles.percent}
                />
                <Text>%</Text>
              </View>
            ))}
            <Text variant="caption" tone={formSum === 10000 ? 'primary' : 'danger'} accessibilityLiveRegion="polite">
              {!formTarget
                ? p.presets.needTarget
                : formSum === 10000
                  ? p.presets.sum('100')
                  : `${p.presets.mustSum} ${Number.isFinite(formSum) ? p.presets.sum(formatBasisPoints(formSum)) : ''}`}
            </Text>
            <View style={styles.row}>
              <Button label={p.cancel} variant="ghost" style={styles.flex} onPress={() => setPresetForm(null)} />
              <Button
                label={p.save}
                style={styles.flex}
                loading={busy === 'preset'}
                disabled={!formTarget || formSum !== 10000}
                onPress={() =>
                  void act(
                    'preset',
                    () =>
                      savePreset(
                        group.id,
                        presetForm.category === ANY ? null : presetForm.category,
                        presetForm.child === ANY ? null : presetForm.child,
                        Object.fromEntries(Object.entries(formBp).filter(([, bp]) => bp > 0)),
                      ),
                    p.presets.saved,
                    () => setPresetForm(null),
                  )
                }
              />
            </View>
          </View>
        ) : null}
      </Section>

      {/* ---------- Cierre de mes ---------- */}
      <Section inset label={p.closings.title}>
        <Text variant="caption" tone="muted">
          {p.closings.hint}
        </Text>
        {writer && toClose.length === 0 ? <Text tone="muted">{p.closings.nothingToClose}</Text> : null}
        {writer
          ? toClose.slice(0, 3).map((month) => {
              const open_ = ledger.expenses.filter(
                (e) => monthOf(e.spent_at) === month && (e.status === 'pending' || e.status === 'disputed'),
              ).length;
              return (
                <View key={month} style={styles.gapSm}>
                  {open_ > 0 ? <Notice tone="info" message={p.closings.pendingWarning(open_)} /> : null}
                  <Button
                    label={p.closings.close(monthLabel(month))}
                    variant="secondary"
                    loading={busy === `close-${month}`}
                    onPress={() =>
                      void act(
                        `close-${month}`,
                        () => closeMonth(group.id, month),
                        p.closings.closed(monthLabel(month)),
                      )
                    }
                  />
                </View>
              );
            })
          : null}
        {data.closings.length === 0 ? <Text tone="muted">{p.closings.none}</Text> : null}
        {data.closings.map((c) => {
          const s = c.snapshot;
          const check = verified[c.id];
          return (
            <View key={c.id} style={[styles.closing, { borderColor: colors.border }]}>
              <Text variant="bodyStrong">{monthLabel(c.month.slice(0, 10))}</Text>
              <Text>
                {p.closings.total(formatCents(Number(s.total_cents), s.currency || currency), Number(s.expenses))}
                {p.closings.pending(Number(s.pending) + Number(s.disputed))}
              </Text>
              {Object.keys(s.by_child ?? {}).length > 0 ? (
                <Text variant="caption" tone="muted">
                  {p.closings.byChild}:{' '}
                  {Object.entries(s.by_child)
                    .map(([name, cents]) => `${name} ${formatCents(Number(cents), s.currency || currency)}`)
                    .join(' · ')}
                </Text>
              ) : null}
              <Text variant="caption" tone="muted">
                {p.closings.byMember}:{' '}
                {Object.entries(s.by_member ?? {})
                  .filter(([, v]) => Number(v.paid) || Number(v.owed))
                  .map(
                    ([name, v]) =>
                      `${name} ${p.closings.paidOwed(
                        formatCents(Number(v.paid), s.currency || currency),
                        formatCents(Number(v.owed), s.currency || currency),
                      )}`,
                  )
                  .join(' · ')}
              </Text>
              <Text variant="caption" tone="muted" selectable>
                {p.closings.hash(shortHash(c.hash))}
              </Text>
              {check === undefined ? (
                <Button
                  label={p.closings.verify}
                  variant="ghost"
                  loading={busy === `verify-${c.id}`}
                  onPress={async () => {
                    setBusy(`verify-${c.id}`);
                    try {
                      const ok = await verifyClosing(c.id);
                      setVerified((v) => ({ ...v, [c.id]: Boolean(ok) }));
                    } catch (e) {
                      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
                    } finally {
                      setBusy(null);
                    }
                  }}
                />
              ) : (
                <Notice tone={check ? 'info' : 'danger'} message={check ? p.closings.verified : p.closings.tampered} />
              )}
            </View>
          );
        })}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  gapSm: { gap: space.xs },
  actions: { flexDirection: 'row', marginLeft: -space.lg },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  percent: { width: 80, textAlign: 'right' },
  track: { height: 8, borderRadius: radius.md, overflow: 'hidden' },
  closing: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.md, gap: space.xs },
});
