import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { Button, Card, ChipGroup, ListRow, Notice, Screen, Text, TextField } from '@/components/ui';
import { archiveGroup, groupErrorMessage, leaveGroup, updateGroup } from '@/features/groups/api';
import { useGroup } from '@/features/groups/hooks';
import { CURRENCIES, kindOptions } from '@/features/groups/kinds';
import { isAdminRole, mustTransferBeforeLeaving, myMember } from '@/features/groups/rules';
import type { GroupKind } from '@/features/groups/types';
import { t } from '@/i18n/es';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';

export default function GroupSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { data: group, loading, reload } = useGroup(id);
  const [draft, setDraft] = useState<{ name?: string; kind?: GroupKind; currency?: string; approval?: boolean }>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  if (loading && !group) return <ActivityIndicator accessibilityLabel={t.common.loading} />;
  if (!group) {
    return (
      <Screen>
        <Notice message={t.groups.detail.notFound} />
      </Screen>
    );
  }

  const me = myMember(group, userId);
  const archived = Boolean(group.archived_at);
  const admin = isAdminRole(me?.role) && !archived;
  const name = draft.name ?? group.name;
  const kind = draft.kind ?? group.kind;
  const currency = draft.currency ?? group.currency;
  const approval = draft.approval ?? group.requires_approval;
  const dirty =
    name.trim() !== group.name ||
    kind !== group.kind ||
    currency !== group.currency ||
    approval !== group.requires_approval;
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
      await reload();
    } catch (e) {
      setNotice({ message: groupErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  async function leave() {
    if (!confirmLeave) return setConfirmLeave(true);
    setBusy('leave');
    try {
      await leaveGroup(group!.id);
      router.dismissTo('/');
    } catch (e) {
      setNotice({ message: groupErrorMessage(e), tone: 'danger' });
      setBusy(null);
    }
  }

  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">
        {t.groups.settings.title}
      </Text>
      <Notice message={notice?.message} tone={notice?.tone} />

      {admin ? (
        <Card style={styles.card}>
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
          <Button
            label={t.groups.settings.save}
            loading={busy === 'save'}
            disabled={!dirty || !name.trim()}
            onPress={() =>
              void act(
                'save',
                () => updateGroup(group.id, { name: name.trim(), kind, currency, requires_approval: approval }),
                t.groups.settings.saved,
              )
            }
          />
        </Card>
      ) : null}

      {me?.role === 'owner' ? (
        <Card style={styles.card}>
          <Button
            label={archived ? t.groups.settings.unarchive : t.groups.settings.archive}
            variant="secondary"
            loading={busy === 'archive'}
            onPress={() => void act('archive', () => archiveGroup(group.id, !archived))}
          />
          <Text variant="caption" tone="muted">
            {t.groups.settings.archiveHint}
          </Text>
        </Card>
      ) : null}

      {me ? (
        <Card style={styles.card}>
          <Button
            label={t.groups.settings.leave}
            variant="danger"
            disabled={blockedLeave}
            loading={busy === 'leave'}
            onPress={() => void leave()}
          />
          <Text variant="caption" tone="muted">
            {blockedLeave
              ? t.groups.settings.leaveOwnerBlocked
              : confirmLeave
                ? t.groups.settings.confirmLeave
                : t.groups.settings.leaveHint}
          </Text>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ card: { gap: space.md } });
