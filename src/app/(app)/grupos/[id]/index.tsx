import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Avatar, Button, Card, ListRow, Notice, Screen, Text, TextField } from '@/components/ui';
import { addMemberWithoutAccount, groupErrorMessage } from '@/features/groups/api';
import { useGroup } from '@/features/groups/hooks';
import { roleLabel } from '@/features/groups/kinds';
import { activeMembers, canWrite, isAdminRole, myMember, sortMembers } from '@/features/groups/rules';
import type { Member } from '@/features/groups/types';
import { t } from '@/i18n/es';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';

function memberHint(m: Member, me: Member | null) {
  return [m.id === me?.id ? t.groups.you : null, roleLabel(m.role), m.user_id ? null : t.groups.noAccount]
    .filter(Boolean)
    .join(' · ');
}

export default function GroupDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { data: group, loading, error, reload } = useGroup(id);
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (loading && !group) {
    return (
      <Screen>
        <ActivityIndicator accessibilityLabel={t.common.loading} />
      </Screen>
    );
  }
  if (!group) {
    return (
      <Screen>
        <Notice message={error ?? t.groups.detail.notFound} />
        <Button label={t.common.back} variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const me = myMember(group, userId);
  const archived = Boolean(group.archived_at);
  const admin = isAdminRole(me?.role) && !archived;
  const writer = canWrite(me?.role) && !archived;
  const members = sortMembers(activeMembers(group));

  async function add() {
    if (!newName.trim()) return;
    setAdding(true);
    setNotice(null);
    try {
      await addMemberWithoutAccount(group!.id, newName.trim());
      setNewName('');
      await reload();
    } catch (e) {
      setNotice(groupErrorMessage(e));
    } finally {
      setAdding(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: group.name }} />
      <View style={styles.header}>
        <Text variant="title" accessibilityRole="header">
          {group.name}
        </Text>
        <Text tone="muted">
          {[t.groups.kinds[group.kind], group.currency, group.requires_approval ? t.groups.detail.approvalOn : null]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>

      {archived ? <Notice tone="info" message={t.groups.detail.archivedNotice} /> : null}
      {me?.role === 'observer' ? <Notice tone="info" message={t.groups.detail.readOnly} /> : null}
      <Notice message={notice ?? error} />

      {admin ? (
        <Button
          label={t.groups.detail.invite}
          onPress={() => router.push({ pathname: '/grupos/[id]/invitar', params: { id: group.id } })}
        />
      ) : null}

      <Text variant="label" tone="muted">
        {t.groups.detail.members} · {members.length}
      </Text>
      <Card>
        {members.map((m) => (
          <View key={m.id} style={styles.member}>
            <Avatar name={m.display_name} size={36} />
            <View style={styles.flex}>
              <ListRow
                label={m.display_name}
                hint={memberHint(m, me)}
                onPress={
                  writer
                    ? () =>
                        router.push({
                          pathname: '/grupos/[id]/miembro/[memberId]',
                          params: { id: group.id, memberId: m.id },
                        })
                    : undefined
                }
              />
            </View>
          </View>
        ))}
      </Card>

      {writer ? (
        <Card style={styles.add}>
          <TextField
            label={t.groups.detail.addWithoutAccount}
            hint={t.groups.detail.addWithoutAccountHint}
            placeholder={t.groups.detail.addPlaceholder}
            value={newName}
            onChangeText={setNewName}
            maxLength={60}
            onSubmitEditing={add}
            returnKeyType="done"
          />
          <Button
            label={t.groups.detail.add}
            variant="secondary"
            loading={adding}
            disabled={!newName.trim()}
            onPress={add}
          />
        </Card>
      ) : null}

      <Text variant="label" tone="muted">
        {t.groups.detail.expensesTitle}
      </Text>
      <Card>
        <Text tone="muted">{t.groups.detail.expensesSoon}</Text>
      </Card>

      {me ? (
        <Card>
          <ListRow
            label={t.groups.detail.settings}
            onPress={() => router.push({ pathname: '/grupos/[id]/ajustes', params: { id: group.id } })}
          />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: space.xs },
  member: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  add: { gap: space.md },
});
