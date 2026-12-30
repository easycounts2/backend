import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DuoMark } from '@/components/brand';
import { LoadState } from '@/components/LoadState';
import { Button, Section, ChipGroup, ListRow, Notice, Screen, Text, TextField } from '@/components/ui';
import { centsToInput, formatCents, parseAmount } from '@/domain';
import { isRunning, missingMembers, rulesInForce } from '@/features/expenses/agreement';
import {
  agreeSilence,
  deleteRule,
  expenseErrorMessage,
  listRules,
  listSilenceAgreements,
  saveRule,
  setDecisionDays,
} from '@/features/expenses/api';
import { silenceMissing } from '@/features/expenses/approvalRules';
import { CATEGORY_IDS, categoryLabel } from '@/features/expenses/categories';
import { missingRules, templatesFor, type RuleTemplate } from '@/features/expenses/ruleTemplates';
import { generalFreedom } from '@/features/expenses/summaries';
import type { ApprovalMode, ApprovalRule } from '@/features/expenses/types';
import { useAgreement } from '@/features/expenses/useAgreement';
import { useGroup } from '@/features/groups/hooks';
import { activeMembers, isAdminRole, myMember } from '@/features/groups/rules';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { PremiumGate } from '@/features/billing/PremiumGate';

const MODES: readonly ApprovalMode[] = ['preapproved', 'ask', 'inform', 'urgent'];
const ANY = 'any';

interface Form {
  ruleId: string | null;
  category: string;
  amount: string;
  mode: ApprovalMode;
  docDays: string;
}

const newForm: Form = { ruleId: null, category: ANY, amount: '', mode: 'preapproved', docDays: '7' };

/** Reglas de aprobación del grupo: modos por categoría e importe, plazo de decisión y silencio pactado. */
function GroupRules() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { data: group, loading, error: groupError, reload: reloadGroup } = useGroup(id);
  const { agreement, reload: reloadAgreement } = useAgreement(id);
  const [rules, setRules] = useState<ApprovalRule[] | null>(null);
  const [agreed, setAgreed] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [days, setDays] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);
  const r = t.expenses.rules;

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setLoadError(null);
      const [list, agreements] = await Promise.all([listRules(id), listSilenceAgreements(id)]);
      setRules(list);
      setAgreed(agreements);
    } catch (e) {
      setLoadError(expenseErrorMessage(e));
    }
  }, [id]);

  useFocusLoad(load);

  if (!group || rules === null) {
    return (
      <LoadState
        loading={loading || (!loadError && rules === null)}
        error={groupError ?? loadError}
        onRetry={() => {
          void reloadGroup();
          void load();
        }}
      />
    );
  }

  const me = myMember(group, userId);
  const admin = isAdminRole(me?.role) && !group.archived_at;
  const decisionDays = group.decision_days ?? 3;
  const missing = silenceMissing(activeMembers(group), agreed);
  const waitingIds = missingMembers(agreement);
  const waiting = activeMembers(group)
    .filter((m) => waitingIds.includes(m.id))
    .map((m) => (m.id === me?.id ? t.groups.you : m.display_name));
  const iAgreed = !!me && agreed.includes(me.id);
  const canAgree = !!me && me.role !== 'observer' && !group.archived_at;

  const categoryOptions = [
    { value: ANY, label: r.anyCategory },
    ...CATEGORY_IDS.map((c) => ({ value: c as string, label: categoryLabel(c) })),
  ];
  const modeOptions = MODES.map((m) => ({ value: m, label: r.modes[m].title }));

  const freedom = generalFreedom(rulesInForce(rules, agreement), isRunning(agreement, null));
  const word =
    freedom.kind === 'all'
      ? r.all
      : freedom.kind === 'upTo'
        ? r.upToWord(formatCents(freedom.cents, group.currency))
        : r.nothing;
  const limit = (rule: ApprovalRule) =>
    rule.max_amount_cents === null ? r.anyAmount : r.upTo(formatCents(rule.max_amount_cents, group.currency));

  const describe = (rule: ApprovalRule) =>
    r.summary(
      rule.category ? categoryLabel(rule.category) : r.anyCategory,
      limit(rule),
      rule.mode === 'urgent' && rule.doc_days
        ? `${r.modes.urgent.title} (${rule.doc_days} d)`
        : r.modes[rule.mode].title,
    );

  const amountCents = form && form.amount.trim() ? parseAmount(form.amount) : null;
  const amountOk = !form || !form.amount.trim() || (amountCents !== null && amountCents > 0);
  const docDays = form ? Number(form.docDays) : NaN;
  const docOk = !form || form.mode !== 'urgent' || (Number.isInteger(docDays) && docDays >= 1 && docDays <= 60);
  const daysValue = days === null ? decisionDays : Number(days);
  const daysOk = Number.isInteger(daysValue) && daysValue >= 1 && daysValue <= 30;

  async function applyTemplate(tpl: RuleTemplate) {
    const todo = missingRules(tpl, rules ?? []);
    await act(
      `tpl-${tpl.id}`,
      async () => {
        // Una a una: si alguna falla, las anteriores quedan y reintentar no las duplica.
        for (const x of todo)
          await saveRule({
            groupId: group!.id,
            mode: x.mode,
            category: x.category,
            maxAmountCents: x.maxAmountCents,
            docDays: x.docDays,
          });
      },
      r.templates.applied,
    );
  }

  async function act(key: string, fn: () => Promise<unknown>, done: string, after?: () => void) {
    setBusy(key);
    setNotice(null);
    try {
      await fn();
      after?.();
      setNotice({ message: done, tone: 'info' });
      await Promise.all([load(), reloadAgreement()]);
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen title={r.title}>
      <Stack.Screen options={{ title: r.title }} />
      <Text variant="display" accessibilityRole="header">
        {r.title}
      </Text>
      {/* En general: arriba lo que cuenta sin preguntar; abajo lo que necesita permiso. */}
      {freedom.kind === 'mixed' ? null : (
        <DuoMark
          top={{ label: r.freeLabel, word }}
          bottom={{
            label: r.askLabel,
            word: freedom.kind === 'all' ? r.nothing : freedom.kind === 'none' ? r.all : r.others,
          }}
        />
      )}
      <Text tone="muted">{r.intro}</Text>
      {!admin ? <Notice tone="info" message={r.adminOnly} /> : null}
      <Notice message={notice?.message} tone={notice?.tone} />

      {agreement?.items.length ? (
        <Section>
          <ListRow
            icon="acuerdo"
            label={t.expenses.agreement.title}
            hint={waiting.length ? t.expenses.agreement.missing(waiting.join(', ')) : t.expenses.agreement.running}
            onPress={() => router.push({ pathname: '/grupos/[id]/acuerdo', params: { id: group.id } })}
          />
        </Section>
      ) : null}

      <Section inset>
        {rules.length === 0 ? <Text tone="muted">{isRunning(agreement, null) ? r.noneAuto : r.none}</Text> : null}
        {rules.map((rule) => (
          <View key={rule.id} style={styles.ruleRow}>
            <View>
              <Text variant="bodyStrong">
                {rule.category ? categoryLabel(rule.category) : r.anyCategory}, {limit(rule)}
              </Text>
              <Text variant="caption" tone="muted">
                {r.modes[rule.mode].body}
              </Text>
              {rule.mode !== 'ask' && agreement && !isRunning(agreement, rule.id) ? (
                <Text variant="caption">{t.expenses.agreement.held}</Text>
              ) : null}
            </View>
            {admin ? (
              <View style={styles.ruleActions}>
                <Button
                  label={r.edit}
                  variant="ghost"
                  onPress={() =>
                    setForm({
                      ruleId: rule.id,
                      category: rule.category ?? ANY,
                      amount: rule.max_amount_cents === null ? '' : centsToInput(rule.max_amount_cents),
                      mode: rule.mode,
                      docDays: String(rule.doc_days ?? 7),
                    })
                  }
                />
                <Button
                  label={r.delete}
                  variant="ghost"
                  loading={busy === `del-${rule.id}`}
                  onPress={() => void act(`del-${rule.id}`, () => deleteRule(rule.id), r.deleted)}
                />
              </View>
            ) : null}
          </View>
        ))}
        {admin && !form ? <Button label={r.add} variant="secondary" onPress={() => setForm(newForm)} /> : null}
        {rules.length > 1 ? (
          <Text variant="caption" tone="muted">
            {r.precedence}
          </Text>
        ) : null}
      </Section>

      {admin && !form ? (
        <>
          <Text variant="label" tone="muted">
            {r.templates.title}
          </Text>
          <Text variant="caption" tone="muted">
            {r.templates.intro}
          </Text>
          {templatesFor(group.kind).map((tpl) => {
            const todo = missingRules(tpl, rules);
            return (
              <Section inset key={tpl.id} label={r.templates.names[tpl.id]}>
                {tpl.rules.map((x, i) => (
                  <Text key={i} variant="caption" tone="muted">
                    ·{' '}
                    {describe({
                      category: x.category,
                      max_amount_cents: x.maxAmountCents,
                      mode: x.mode,
                      doc_days: x.docDays,
                    } as ApprovalRule)}
                  </Text>
                ))}
                {todo.length ? (
                  <Button
                    label={r.templates.apply(todo.length)}
                    variant="secondary"
                    loading={busy === `tpl-${tpl.id}`}
                    disabled={busy !== null}
                    onPress={() => void applyTemplate(tpl)}
                  />
                ) : (
                  <Text variant="caption">{r.templates.allThere}</Text>
                )}
              </Section>
            );
          })}
        </>
      ) : null}

      {admin && form ? (
        <Section inset>
          <ChipGroup
            label={r.category}
            options={categoryOptions}
            value={form.category}
            onChange={(v) => setForm({ ...form, category: v })}
          />
          <TextField
            label={r.maxAmount}
            hint={amountOk ? r.maxAmountHint : r.invalidAmount}
            value={form.amount}
            onChangeText={(v) => setForm({ ...form, amount: v })}
            keyboardType="decimal-pad"
          />
          <ChipGroup
            label={r.mode}
            options={modeOptions}
            value={form.mode}
            onChange={(v) => setForm({ ...form, mode: v })}
          />
          <Text variant="caption" tone="muted">
            {r.modes[form.mode].body}
          </Text>
          {form.mode === 'urgent' ? (
            <TextField
              label={r.docDays}
              hint={docOk ? undefined : r.invalidDays}
              value={form.docDays}
              onChangeText={(v) => setForm({ ...form, docDays: v })}
              keyboardType="number-pad"
            />
          ) : null}
          <View style={styles.actions}>
            <Button label={r.cancel} variant="ghost" style={styles.flex} onPress={() => setForm(null)} />
            <Button
              label={r.save}
              style={styles.flex}
              loading={busy === 'save'}
              disabled={!amountOk || !docOk}
              onPress={() =>
                void act(
                  'save',
                  () =>
                    saveRule({
                      groupId: group.id,
                      ruleId: form.ruleId,
                      mode: form.mode,
                      category: form.category === ANY ? null : form.category,
                      maxAmountCents: amountCents,
                      docDays: form.mode === 'urgent' ? docDays : null,
                    }),
                  r.saved,
                  () => setForm(null),
                )
              }
            />
          </View>
        </Section>
      ) : null}

      <Section inset label={r.decisionDays}>
        <Text variant="caption" tone="muted">
          {r.decisionDaysHint}
        </Text>
        {admin ? (
          <View style={styles.actions}>
            <View style={styles.flex}>
              <TextField
                label={r.decisionDays}
                hideLabel
                value={days ?? String(decisionDays)}
                onChangeText={setDays}
                keyboardType="number-pad"
              />
            </View>
            <Button
              label={r.save}
              variant="secondary"
              loading={busy === 'days'}
              disabled={!daysOk || daysValue === decisionDays}
              onPress={() =>
                void act(
                  'days',
                  () => setDecisionDays(group.id, daysValue),
                  r.decisionDaysSaved,
                  () => {
                    setDays(null);
                    void reloadGroup();
                  },
                )
              }
            />
          </View>
        ) : (
          <Text>{decisionDays}</Text>
        )}
      </Section>

      <Section inset label={r.silenceTitle}>
        <Text variant="caption" tone="muted">
          {r.silenceBody}
        </Text>
        <Text tone={missing.length === 0 ? 'primary' : 'muted'}>
          {missing.length === 0 ? r.silenceActive : r.silenceMissing(missing.map((m) => m.display_name).join(', '))}
        </Text>
        {canAgree ? (
          <Button
            label={iAgreed ? r.silenceWithdraw : r.silenceAgree}
            variant={iAgreed ? 'ghost' : 'secondary'}
            loading={busy === 'silence'}
            onPress={() =>
              void act(
                'silence',
                () => agreeSilence(group.id, !iAgreed),
                iAgreed ? r.silenceWithdrawn : r.silenceAgreed,
              )
            }
          />
        ) : null}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  flex: { flex: 1 },
  ruleRow: { gap: space.xs },
  ruleActions: { flexDirection: 'row', marginLeft: -space.lg },
  actions: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
});

export default function GatedGroupRules() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <PremiumGate groupId={id} feature="advancedApproval">
      <GroupRules />
    </PremiumGate>
  );
}
