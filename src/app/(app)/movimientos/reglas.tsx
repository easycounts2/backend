import * as Crypto from 'expo-crypto';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DemoBanner } from '@/components/DemoBanner';
import { Button, Section, ChipGroup, ListRow, Notice, Screen, ScreenSkeleton, Text, TextField } from '@/components/ui';
import { formatCents, parseAmount } from '@/domain';
import { useShareGroups } from '@/features/bank/demoGroups';
import { useBank } from '@/features/bank/hooks';
import type { ShareAction, ShareRule } from '@/features/bank/shareRules';
import { CATEGORY_IDS, categoryLabel } from '@/features/expenses/categories';
import { canWrite, myMember } from '@/features/groups/rules';
import { t } from '@/i18n';
import { space } from '@/theme';

const ANY = 'any';
const ACTIONS: readonly ShareAction[] = ['suggest', 'auto'];

interface Form {
  merchant: string;
  category: string;
  amount: string;
  groupId: string | null;
  action: ShareAction;
}

/** Reglas personales para compartir desde el banco. Solo en este dispositivo. */
export default function ShareRulesScreen() {
  const params = useLocalSearchParams<{ merchant?: string; group?: string; category?: string }>();
  const bank = useBank();
  const { data: groups, loading: loadingGroups, nameOf: groupName } = useShareGroups(bank);
  const prefilled = Boolean(params.merchant || params.group);
  const [form, setForm] = useState<Form | null>(() =>
    prefilled
      ? {
          merchant: params.merchant ?? '',
          category: params.category ?? ANY,
          amount: '',
          groupId: params.group ?? null,
          action: 'suggest',
        }
      : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const s = t.movements.shareRules;

  if (bank.loading || loadingGroups) {
    return (
      <Screen>
        <ScreenSkeleton />
      </Screen>
    );
  }

  const writable = groups.filter((g) => !g.archived_at && canWrite(myMember(g, bank.userId)?.role));
  const amountCents = form?.amount.trim() ? parseAmount(form.amount) : null;
  const amountOk = !form || !form.amount.trim() || (amountCents !== null && amountCents > 0);
  const groupId = form?.groupId ?? (writable.length === 1 ? writable[0].id : null);

  const describe = (r: ShareRule) =>
    s.summary(
      [
        r.merchant ? `«${r.merchant}»` : s.anyMerchant,
        r.category ? categoryLabel(r.category) : null,
        r.maxAmountCents !== null ? s.upTo(formatCents(r.maxAmountCents, 'EUR')) : null,
      ]
        .filter(Boolean)
        .join(' · '),
      groupName(r.groupId),
      s.actions[r.action].title,
    );

  async function save() {
    if (!form || !groupId) return;
    const rule: ShareRule = {
      id: Crypto.randomUUID(),
      merchant: form.merchant.trim() || null,
      category: form.category === ANY ? null : form.category,
      maxAmountCents: amountCents,
      groupId,
      action: form.action,
      createdAt: new Date().toISOString(),
    };
    await bank.saveRules([...bank.rules, rule]);
    setForm(null);
    setNotice(s.saved);
  }

  async function remove(id: string) {
    await bank.saveRules(bank.rules.filter((r) => r.id !== id));
    setNotice(s.deleted);
  }

  return (
    <Screen title={s.title}>
      <Stack.Screen options={{ title: s.title }} />
      <Text variant="display" accessibilityRole="header">
        {s.title}
      </Text>
      {bank.connection?.mode === 'demo' ? <DemoBanner /> : null}
      <Text tone="muted">{s.intro}</Text>
      {notice ? <Notice tone="info" message={notice} /> : null}

      <Section inset>
        <ListRow
          label={s.suggestions}
          hint={s.suggestionsHint}
          value={!bank.inbox.suggestionsOff}
          onValueChange={(on) => void bank.saveInbox({ ...bank.inbox, suggestionsOff: !on })}
        />
      </Section>

      <Section inset>
        {bank.rules.length === 0 ? <Text tone="muted">{s.none}</Text> : null}
        {bank.rules.map((r) => (
          <View key={r.id} style={styles.row}>
            <View style={styles.flex}>
              <Text variant="bodyStrong">{describe(r)}</Text>
              <Text variant="caption" tone="muted">
                {s.actions[r.action].body}
              </Text>
            </View>
            <Button label={s.delete} variant="ghost" onPress={() => void remove(r.id)} />
          </View>
        ))}
        {!form ? (
          <Button
            label={s.add}
            variant="secondary"
            onPress={() => setForm({ merchant: '', category: ANY, amount: '', groupId: null, action: 'suggest' })}
          />
        ) : null}
      </Section>

      {form ? (
        <Section inset>
          {writable.length === 0 ? <Notice message={s.noGroups} /> : null}
          <TextField
            label={s.merchant}
            hint={s.merchantHint}
            value={form.merchant}
            onChangeText={(v) => setForm({ ...form, merchant: v })}
            maxLength={60}
            autoCapitalize="none"
          />
          <ChipGroup
            label={s.category}
            options={[
              { value: ANY, label: s.anyCategory },
              ...CATEGORY_IDS.map((c) => ({ value: c as string, label: categoryLabel(c) })),
            ]}
            value={form.category}
            onChange={(v) => setForm({ ...form, category: v })}
          />
          <TextField
            label={s.maxAmount}
            hint={amountOk ? s.maxAmountHint : s.invalidAmount}
            value={form.amount}
            onChangeText={(v) => setForm({ ...form, amount: v })}
            keyboardType="decimal-pad"
          />
          {writable.length > 0 ? (
            <ChipGroup
              label={s.group}
              options={writable.map((g) => ({ value: g.id, label: g.name }))}
              value={groupId ?? ''}
              onChange={(v) => setForm({ ...form, groupId: v })}
            />
          ) : null}
          <ChipGroup
            label={s.action}
            options={ACTIONS.map((a) => ({ value: a, label: s.actions[a].title }))}
            value={form.action}
            onChange={(v) => setForm({ ...form, action: v })}
          />
          <Text variant="caption" tone="muted">
            {s.actions[form.action].body}
          </Text>
          <View style={styles.row}>
            <Button label={s.cancel} variant="ghost" style={styles.flex} onPress={() => setForm(null)} />
            <Button label={s.save} style={styles.flex} disabled={!amountOk || !groupId} onPress={() => void save()} />
          </View>
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
});
