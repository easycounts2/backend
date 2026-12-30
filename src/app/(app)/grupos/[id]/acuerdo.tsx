import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Mark } from '@/components/brand';
import { LoadState } from '@/components/LoadState';
import { Avatar, Button, ListRow, Notice, Rule, Screen, Section, Text } from '@/components/ui';
import { formatCents } from '@/domain';
import { missingMembers, waitsForMe } from '@/features/expenses/agreement';
import { agreeRules, expenseErrorMessage, listRules } from '@/features/expenses/api';
import { categoryLabel } from '@/features/expenses/categories';
import type { ApprovalRule } from '@/features/expenses/types';
import { leaveForLater, useAgreement } from '@/features/expenses/useAgreement';
import { useGroup } from '@/features/groups/hooks';
import { activeMembers, myMember, sortMembers } from '@/features/groups/rules';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import { goBackOr } from '@/lib/upFrom';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { space } from '@/theme';

/** Qué contaría sin preguntar y quién lo ha aceptado. Las barras se alinean con el sí de todos. */
export default function GroupAgreement() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, isGuest } = useAuth();
  const { data: group, loading, error: groupError, reload: reloadGroup } = useGroup(id);
  const { agreement, error, reload } = useAgreement(id);
  const [rules, setRules] = useState<ApprovalRule[] | null>(null);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);
  const a = t.expenses.agreement;

  // Estable: si cambiara en cada pintado, useFocusLoad volvería a pedir las reglas sin parar.
  const loadRules = useCallback(async () => {
    if (!id) return;
    try {
      setRules(await listRules(id));
      setRulesError(null);
    } catch (e) {
      setRulesError(expenseErrorMessage(e));
    }
  }, [id]);
  useFocusLoad(loadRules);

  const failed = groupError ?? error ?? rulesError;
  if (!group || !agreement || !rules)
    return (
      <LoadState
        loading={!failed && (loading || !agreement || !rules)}
        error={failed}
        onRetry={() => void Promise.all([reloadGroup(), reload(), loadRules()])}
        backTo={`/grupos/${id}`}
      />
    );

  const me = myMember(group, session?.user.id ?? null);
  const people = sortMembers(activeMembers(group)).filter((m) => m.user_id && m.role !== 'observer');
  const missing = new Set(missingMembers(agreement));
  const mine = waitsForMe(agreement, me?.id);
  const canDecide = !!me && me.role !== 'observer' && !group.archived_at && agreement.required;
  const some = agreement.items.length > 0;
  const status = !some ? a.none : missing.size === 0 ? a.running : a.waiting(missing.size, people.length);

  async function decide(agree: boolean) {
    setBusy(true);
    setNotice(null);
    try {
      await agreeRules(group!.id, agree, agreement!.hash);
      if (agree) haptic('paso');
      setNotice({ message: agree ? a.agreed : a.withdrawn, tone: 'info' });
    } catch (e) {
      setNotice({ message: expenseErrorMessage(e), tone: 'danger' });
    }
    // También si ha fallado: puede que las reglas hayan cambiado mientras se miraban.
    await Promise.all([reload(), loadRules()]);
    setBusy(false);
  }

  const describe = (ruleId: string | null) => {
    const rule = rules.find((r) => r.id === ruleId);
    const r = t.expenses.rules;
    if (!rule) return { title: a.auto, body: r.modes.preapproved.body };
    const limit =
      rule.max_amount_cents === null ? r.anyAmount : r.upTo(formatCents(rule.max_amount_cents, group.currency));
    return {
      title: `${rule.category ? categoryLabel(rule.category) : r.anyCategory}, ${limit}`,
      body: rule.mode === 'urgent' && rule.doc_days ? a.urgent(rule.doc_days) : r.modes[rule.mode].body,
    };
  };

  const dock =
    canDecide && some && mine ? (
      <View style={styles.dock}>
        {isGuest ? (
          <>
            <Text variant="caption">{a.needsAccount}</Text>
            <Button label={t.guest.create} onPress={() => router.push('/perfil/crear-cuenta')} />
          </>
        ) : (
          <Button label={a.agree} loading={busy} onPress={() => void decide(true)} />
        )}
        <Button
          label={a.later}
          variant="ghost"
          disabled={busy}
          onPress={() => void leaveForLater(group.id, agreement.hash).then(() => goBackOr(`/grupos/${group.id}`))}
        />
      </View>
    ) : null;

  return (
    <Screen title={a.title} dock={dock}>
      <Stack.Screen options={{ title: a.title }} />
      <Text variant="display" accessibilityRole="header">
        {a.title}
      </Text>
      <View style={styles.circle} accessibilityLiveRegion="polite">
        {/* Solo si hay algo que aceptar entre todos: sin propuesta, el símbolo no mediría nada. */}
        {some && people.length ? <Mark size={120} apart={missing.size / people.length} /> : null}
        <Text variant="title" style={styles.center}>
          {status}
        </Text>
      </View>
      <Notice message={notice?.message} tone={notice?.tone} />
      <Text tone="muted">{some && missing.size === 0 ? a.introOn : a.intro}</Text>

      {some ? (
        <Section label={a.what}>
          {agreement.items.map((i) => {
            const d = describe(i.rule);
            return (
              <Fragment key={i.rule ?? 'auto'}>
                <View style={styles.item}>
                  <Text variant="bodyStrong">{d.title}</Text>
                  <Text variant="caption" tone="muted">
                    {d.body}
                  </Text>
                  {i.missing.length ? (
                    <Text variant="caption">{a.held}</Text>
                  ) : (
                    <Text variant="caption" tone="primary">
                      {a.on}
                    </Text>
                  )}
                </View>
                <Rule />
              </Fragment>
            );
          })}
        </Section>
      ) : null}

      {some && agreement.required ? (
        <Section label={a.who}>
          {people.map((m) => (
            <Fragment key={m.id}>
              <View style={styles.person} accessible>
                <Avatar name={m.display_name} size={40} />
                <Text variant="bodyStrong" style={styles.flex}>
                  {m.id === me?.id ? t.groups.you : m.display_name}
                </Text>
                <Text variant="caption" tone={missing.has(m.id) ? 'muted' : 'primary'}>
                  {missing.has(m.id) ? a.notYet : a.yes}
                </Text>
              </View>
              <Rule />
            </Fragment>
          ))}
        </Section>
      ) : null}

      <ListRow
        icon="aprobar"
        label={t.expenses.rules.open}
        hint={a.rulesHint}
        onPress={() => router.push({ pathname: '/grupos/[id]/reglas', params: { id: group.id } })}
      />

      {canDecide && some && !mine ? (
        <View style={styles.dock}>
          <Button label={a.withdraw} variant="secondary" loading={busy} onPress={() => void decide(false)} />
          <Text variant="caption" tone="muted">
            {a.withdrawHint}
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  dock: { gap: space.sm },
  circle: { alignItems: 'center', gap: space.md, paddingVertical: space.md },
  center: { textAlign: 'center' },
  item: { gap: space.xs, paddingVertical: space.md },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  flex: { flex: 1 },
});
