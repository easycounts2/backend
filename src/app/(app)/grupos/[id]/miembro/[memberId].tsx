import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Avatar, Button, Section, Notice, Screen, ScreenSkeleton, Text, TextField } from '@/components/ui';
import { changeRole, groupErrorMessage, removeMember, renameMember } from '@/features/groups/api';
import { useGroup } from '@/features/groups/hooks';
import { roleLabel } from '@/features/groups/kinds';
import { assignableRoles, canRemove, canWrite, myMember } from '@/features/groups/rules';
import type { MemberRole } from '@/features/groups/types';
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

  const setRole = (r: MemberRole) => act(`role-${r}`, () => changeRole(member.id, r), t.groups.member.saved);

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
              <Button
                label={t.groups.member.makeOwner}
                variant="accent"
                loading={busy === 'role-owner'}
                onPress={() => void setRole('owner')}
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
          <Button
            label={t.groups.member.remove}
            variant="danger"
            loading={busy === 'remove'}
            onPress={() => void act('remove', () => removeMember(member.id), t.groups.member.removed, true)}
          />
          <Text variant="caption" tone="muted">
            {t.groups.member.removeHint}
          </Text>
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: space.xs },
  center: { textAlign: 'center' },
  card: { gap: space.md },
});
