import { router, useLocalSearchParams } from 'expo-router';
import { FormHead } from '@/components/FormHead';
import { LoadState } from '@/components/LoadState';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Section, ChipGroup, ListRow, Notice, Screen, ScreenSkeleton, Text, TextField } from '@/components/ui';
import { formatCents } from '@/domain';
import { missingMembers } from '@/features/expenses/agreement';
import { getBalances, setAgreedPercents } from '@/features/expenses/api';
import { formatBasisPoints, parsePercent } from '@/features/expenses/draft';
import { netOf } from '@/features/expenses/rules';
import { useAgreement } from '@/features/expenses/useAgreement';
import { archiveGroup, groupErrorMessage, leaveGroup, updateGroup } from '@/features/groups/api';
import { useGroup } from '@/features/groups/hooks';
import { CURRENCIES, kindOptions } from '@/features/groups/kinds';
import { NoticePrefsCard } from '@/features/groups/NoticePrefsCard';
import { activeMembers, isAdminRole, mustTransferBeforeLeaving, myMember, sortMembers } from '@/features/groups/rules';
import type { GroupKind } from '@/features/groups/types';
import { setNoMessages, useNoMessages } from '@/features/safety/api';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';

export default function GroupSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { data: group, loading, error, reload } = useGroup(id);
  const { agreement, reload: reloadAgreement } = useAgreement(id);
  const quiet = useNoMessages(id);
  const [draft, setDraft] = useState<{
    name?: string;
    kind?: GroupKind;
    currency?: string;
    approval?: boolean;
    autoAccept?: boolean;
  }>({});
  const [percents, setPercents] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  if (loading && !group)
    return (
      <Screen>
        <ScreenSkeleton />
      </Screen>
    );
  if (!group) {
    return <LoadState loading={false} error={error} onRetry={() => void reload()} backTo={`/grupos/${id}`} />;
  }

  const me = myMember(group, userId);
  const archived = Boolean(group.archived_at);
  const admin = isAdminRole(me?.role) && !archived;
  const name = draft.name ?? group.name;
  const kind = draft.kind ?? group.kind;
  const currency = draft.currency ?? group.currency;
  const approval = draft.approval ?? group.requires_approval;
  const autoAccept = draft.autoAccept ?? Boolean(group.auto_accept);
  const dirty =
    name.trim() !== group.name ||
    kind !== group.kind ||
    currency !== group.currency ||
    approval !== group.requires_approval ||
    autoAccept !== Boolean(group.auto_accept);
  const members = sortMembers(activeMembers(group));
  const waitingIds = missingMembers(agreement);
  const waiting = members
    .filter((m) => waitingIds.includes(m.id))
    .map((m) => (m.id === me?.id ? t.groups.you : m.display_name));
  const percentText = (mid: string) =>
    percents[mid] ??
    (members.find((m) => m.id === mid)?.default_basis_points != null
      ? formatBasisPoints(members.find((m) => m.id === mid)!.default_basis_points!)
      : '');
  const parsedPercents = members.map((m) => [m.id, parsePercent(percentText(m.id) || '0')] as const);
  const percentSum = parsedPercents.reduce((a, [, v]) => a + (v ?? 0), 0);
  const percentsValid = parsedPercents.every(([, v]) => v !== null) && percentSum === 10000;
  const hasAgreed = members.some((m) => m.default_basis_points != null);
  const blockedLeave = mustTransferBeforeLeaving(group, userId);
  const currencies = CURRENCIES.includes(currency as (typeof CURRENCIES)[number])
    ? CURRENCIES
    : [currency, ...CURRENCIES];

  async function act(key: string, fn: () => Promise<unknown>, done?: string) {
    setBusy(key);
    setNotice(null);
    try {
      await fn();
      if (done) setNotice({ message: done, tone: 'info' });
      setDraft({});
      setPercents({});
      await Promise.all([reload(), reloadAgreement()]);
    } catch (e) {
      setNotice({ message: groupErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  async function leave() {
    setBusy('leave');
    if (!confirmLeave) {
      // Irse siempre se puede: si no se llega a leer el saldo, se pregunta sin él.
      const net = await getBalances(group!.id)
        .then((b) => netOf(b, me?.id))
        .catch(() => 0);
      const left = formatCents(Math.abs(net), group!.currency);
      const g = t.groups.settings;
      setConfirmLeave(net < 0 ? g.confirmLeaveOwe(left) : net > 0 ? g.confirmLeaveOwed(left) : g.confirmLeave);
      return setBusy(null);
    }
    try {
      await leaveGroup(group!.id);
      router.dismissTo('/');
    } catch (e) {
      setNotice({ message: groupErrorMessage(e), tone: 'danger' });
      setBusy(null);
    }
  }

  const save = (
    <Button
      label={t.groups.settings.save}
      loading={busy === 'save'}
      disabled={!name.trim()}
      onPress={() =>
        void act(
          'save',
          () =>
            updateGroup(group.id, {
              name: name.trim(),
              kind,
              currency,
              requires_approval: approval,
              auto_accept: autoAccept,
            }),
          autoAccept && !group.auto_accept && agreement?.required
            ? t.expenses.agreement.proposed
            : t.groups.settings.saved,
        )
      }
    />
  );

  return (
    <Screen title={t.groups.settings.title} dock={admin && dirty ? save : null}>
      {/* Abierto mientras haya cambios sin guardar. */}
      <FormHead title={t.groups.settings.title} left={dirty ? 0.6 : 0} />
      <Notice message={notice?.message} tone={notice?.tone} />

      <Section inset>
        <ListRow
          label={t.expenses.rules.open}
          hint={t.expenses.rules.openHint}
          onPress={() => router.push({ pathname: '/grupos/[id]/reglas', params: { id: group.id } })}
        />
        {agreement?.items.length ? (
          <ListRow
            label={t.expenses.agreement.title}
            hint={waiting.length ? t.expenses.agreement.missing(waiting.join(', ')) : t.expenses.agreement.running}
            onPress={() => router.push({ pathname: '/grupos/[id]/acuerdo', params: { id: group.id } })}
          />
        ) : null}
        <ListRow
          label={t.planning.open}
          hint={t.planning.openHint}
          onPress={() => router.push({ pathname: '/grupos/[id]/presupuesto', params: { id: group.id } })}
        />
        <ListRow
          label={t.stats.open}
          hint={t.stats.openHint}
          onPress={() => router.push({ pathname: '/grupos/[id]/estadisticas', params: { id: group.id } })}
        />
        <ListRow
          label={t.legalReport.open}
          hint={t.legalReport.openHint}
          onPress={() => router.push({ pathname: '/grupos/[id]/informe', params: { id: group.id } })}
        />
        <ListRow
          label={t.premium.title}
          hint={t.premium.perGroup}
          onPress={() => router.push({ pathname: '/grupos/[id]/premium', params: { id: group.id } })}
        />
      </Section>

      {admin ? (
        <Section inset>
          <TextField
            label={t.groups.new.name}
            value={name}
            onChangeText={(v) => setDraft((d) => ({ ...d, name: v }))}
            maxLength={60}
          />
          <ChipGroup
            label={t.groups.new.kind}
            options={kindOptions}
            value={kind}
            onChange={(v) => setDraft((d) => ({ ...d, kind: v }))}
          />
          <ChipGroup
            label={t.groups.new.currency}
            options={currencies.map((c) => ({ value: c, label: c }))}
            value={currency}
            onChange={(v) => setDraft((d) => ({ ...d, currency: v }))}
          />
          <Text variant="caption" tone="muted">
            {t.groups.settings.currencyLocked}
          </Text>
          <ListRow
            label={t.groups.new.approval}
            hint={t.groups.new.approvalHint}
            value={approval}
            onValueChange={(v) => setDraft((d) => ({ ...d, approval: v }))}
          />
          <ListRow
            label={t.expenses.autoAccept}
            hint={t.expenses.autoAcceptHint}
            value={autoAccept}
            onValueChange={(v) => setDraft((d) => ({ ...d, autoAccept: v }))}
          />
        </Section>
      ) : null}

      {admin && members.length > 1 ? (
        <Section inset label={t.expenses.agreed.title}>
          <Text variant="caption" tone="muted">
            {t.expenses.agreed.hint}
          </Text>
          {members.map((m) => (
            <View key={m.id} style={styles.row}>
              <Text style={styles.flex}>{m.display_name}</Text>
              <TextField
                label={t.expenses.form.perPersonLabel(m.display_name)}
                hideLabel
                value={percentText(m.id)}
                onChangeText={(v) => setPercents((p) => ({ ...p, [m.id]: v }))}
                keyboardType="decimal-pad"
                style={styles.percent}
              />
              <Text>%</Text>
            </View>
          ))}
          {!percentsValid && Object.keys(percents).length > 0 ? (
            <Text variant="caption" tone="danger">
              {percentSum < 10000
                ? t.expenses.form.errors.percentMissing(formatBasisPoints(10000 - percentSum))
                : t.expenses.form.errors.percentExtra(formatBasisPoints(percentSum - 10000))}
            </Text>
          ) : null}
          <Button
            label={t.expenses.agreed.save}
            variant="secondary"
            loading={busy === 'agreed'}
            disabled={!percentsValid || Object.keys(percents).length === 0}
            onPress={() =>
              void act(
                'agreed',
                () => setAgreedPercents(group.id, Object.fromEntries(parsedPercents.map(([k, v]) => [k, v ?? 0]))),
                t.expenses.agreed.saved,
              )
            }
          />
          {hasAgreed ? (
            <Button
              label={t.expenses.agreed.clear}
              variant="ghost"
              loading={busy === 'agreedClear'}
              onPress={() => void act('agreedClear', () => setAgreedPercents(group.id, {}), t.expenses.agreed.saved)}
            />
          ) : null}
        </Section>
      ) : null}

      {me && me.role !== 'observer' && !archived ? (
        <Section label={t.safety.title}>
          <ListRow
            label={t.safety.noMessages}
            hint={t.safety.noMessagesHint}
            value={quiet.on}
            disabled={busy === 'quiet'}
            onValueChange={(v) => void act('quiet', () => setNoMessages(group.id, v).then(quiet.reload))}
          />
          <ListRow label={t.safety.open} hint={t.safety.openHint} onPress={() => router.push('/seguridad')} />
        </Section>
      ) : null}

      {me ? <NoticePrefsCard groupId={group.id} memberId={me.id} /> : null}

      {me?.role === 'owner' ? (
        <Section inset>
          <Button
            label={archived ? t.groups.settings.unarchive : t.groups.settings.archive}
            variant="secondary"
            loading={busy === 'archive'}
            onPress={() => void act('archive', () => archiveGroup(group.id, !archived))}
          />
          <Text variant="caption" tone="muted">
            {t.groups.settings.archiveHint}
          </Text>
        </Section>
      ) : null}

      {me ? (
        <Section inset>
          <Button
            label={t.groups.settings.leave}
            variant="danger"
            disabled={blockedLeave}
            loading={busy === 'leave'}
            onPress={() => void leave()}
          />
          <Text variant="caption" tone="muted">
            {blockedLeave ? t.groups.settings.leaveOwnerBlocked : (confirmLeave ?? t.groups.settings.leaveHint)}
          </Text>
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  percent: { width: 88, textAlign: 'right' },
});
