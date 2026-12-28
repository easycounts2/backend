import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Avatar, Button, Section, Notice, Screen, ScreenSkeleton, Text, TextField } from '@/components/ui';
import { formatCents } from '@/domain';
import { getBalances } from '@/features/expenses/api';
import { netOf } from '@/features/expenses/rules';
import { changeRole, groupErrorMessage, removeMember, renameMember } from '@/features/groups/api';
import { useGroup } from '@/features/groups/hooks';
import { roleLabel } from '@/features/groups/kinds';
import { assignableRoles, canRemove, canWrite, myMember } from '@/features/groups/rules';
import type { MemberRole } from '@/features/groups/types';
import { useReportChannel } from '@/features/reports/api';
import { TellThem } from '@/features/reports/TellThem';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';
import { goBackOr } from '@/lib/upFrom';

export default function MemberDetail() {
  const { id, memberId } = useLocalSearchParams<{ id: string; memberId: string }>();
  const { session, isGuest } = useAuth();
  const userId = session?.user.id ?? null;
  const { data: group, loading, error, reload } = useGroup(id);
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  const channel = useReportChannel();
  const [askOwner, setAskOwner] = useState(false);
  const [askRemove, setAskRemove] = useState<string | null>(null);

  const member = group?.members.find((m) => m.id === memberId) ?? null;
  if (loading && !member)
    return (
      <Screen>
        <ScreenSkeleton />
      </Screen>
    );
  if (!group || !member) {
    return <LoadState loading={false} error={error} onRetry={() => void reload()} backTo={`/grupos/${id}`} />;
  }

  const mine = myMember(group, userId)?.role ?? null;
  const archived = Boolean(group.archived_at);
  const roles = archived ? [] : assignableRoles(mine, member, userId);
  const removable = !archived && canRemove(mine, member, userId);
  const renamable = !archived && !member.user_id && canWrite(mine, isGuest);

  async function act(key: string, fn: () => Promise<unknown>, done: string, back = false) {
    setBusy(key);
    setNotice(null);
    try {
      await fn();
      if (back) return goBackOr(`/grupos/${id}`);
      setNotice({ message: done, tone: 'info' });
      await reload();
    } catch (e) {
      setNotice({ message: groupErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  const setRole = (r: MemberRole) => {
    setAskOwner(false);
    return act(`role-${r}`, () => changeRole(member.id, r), t.groups.member.saved);
  };

  /** El primer toque pregunta, con lo que quede por saldar a la vista. El segundo quita. */
  async function remove() {
    if (askRemove) return act('remove', () => removeMember(member!.id), t.groups.member.removed, true);
    setBusy('remove');
    setNotice(null);
    try {
      const net = netOf(await getBalances(group!.id), member!.id);
      const left = formatCents(Math.abs(net), group!.currency);
      const m = t.groups.member;
      setAskRemove(net < 0 ? m.confirmRemoveOwes(left) : net > 0 ? m.confirmRemoveOwed(left) : m.confirmRemove);
    } catch (e) {
      // Sin saber si debe algo no se quita a nadie.
      setNotice({ message: groupErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <View style={styles.header}>
        <Avatar name={member.display_name} size={72} />
        <Text variant="display" accessibilityRole="header">
          {member.display_name}
        </Text>
        <Text tone="muted">
          {[roleLabel(member.role), member.user_id ? null : t.groups.noAccount].filter(Boolean).join(' · ')}
        </Text>
        <Text variant="caption" tone="muted" style={styles.center}>
          {t.groups.roleHints[member.role]}
        </Text>
      </View>

      <Notice message={notice?.message} tone={notice?.tone} />

      {renamable ? <TellThem memberId={member.id} name={member.display_name} /> : null}

      {renamable ? (
        <Section inset>
          <TextField
            label={t.groups.member.rename}
            value={name ?? member.display_name}
            onChangeText={setName}
            maxLength={60}
          />
          <Button
            label={t.groups.settings.save}
            variant="secondary"
            loading={busy === 'rename'}
            disabled={!name?.trim() || name.trim() === member.display_name}
            onPress={() => act('rename', () => renameMember(member.id, name!.trim()), t.groups.member.saved)}
          />
        </Section>
      ) : null}

      {roles.length ? (
        <Section inset>
          <Text variant="label" tone="muted">
            {t.groups.member.changeRole}
          </Text>
          {roles
            .filter((r) => r !== 'owner')
            .map((r) => (
              <Button
                key={r}
                label={roleLabel(r)}
                variant="secondary"
                loading={busy === `role-${r}`}
                onPress={() => void setRole(r)}
              />
            ))}
          {roles.includes('owner') ? (
            <>
              {/* Encima del botón, como al quitar a alguien: un doble toque no cede el grupo. */}
              {askOwner ? <Notice message={t.groups.member.confirmOwner(member.display_name)} tone="danger" /> : null}
              <Button
                label={t.groups.member.makeOwner}
                variant="accent"
                loading={busy === 'role-owner'}
                onPress={() => (askOwner ? void setRole('owner') : setAskOwner(true))}
              />
              <Text variant="caption" tone="muted">
                {t.groups.member.makeOwnerHint}
              </Text>
            </>
          ) : null}
        </Section>
      ) : null}

      {removable ? (
        <Section inset>
          {/* Encima del botón: aparece a la vista y lo aparta del dedo, así un doble toque no quita a nadie. */}
          {askRemove ? <Notice message={askRemove} tone="danger" /> : null}
          <Button
            label={t.groups.member.remove}
            variant="danger"
            loading={busy === 'remove'}
            onPress={() => void remove()}
          />
          <Text variant="caption" tone="muted">
            {t.groups.member.removeHint}
          </Text>
        </Section>
      ) : null}

      {channel?.open && member.user_id !== userId ? (
        <Button
          label={t.reports.titlePerson}
          variant="ghost"
          onPress={() => router.push({ pathname: '/denunciar', params: { persona: member.id } })}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: space.xs },
  center: { textAlign: 'center' },
  card: { gap: space.md },
});
