import { router } from 'expo-router';

import { OfflineNotice } from '@/components/OfflineNotice';
import { Button, ListRow, Notice, Screen, SkeletonList, Text } from '@/components/ui';
import { useGroups } from '@/features/groups/hooks';
import { activeMembers } from '@/features/groups/rules';
import { t } from '@/i18n';

/** Los grupos archivados, fuera de «Tus grupos»: desde aquí se consultan y, en sus ajustes, se recuperan. */
export default function ArchivedGroups() {
  const { data: groups, loading, error, reload, offlineSince } = useGroups();
  const archived = groups.filter((g) => g.archived_at);
  return (
    <Screen title={t.groups.archived}>
      <OfflineNotice since={offlineSince} />
      <Text variant="display" accessibilityRole="header">
        {t.groups.archived}
      </Text>
      <Notice message={error} />
      {error ? <Button label={t.common.retry} variant="ghost" onPress={() => void reload()} /> : null}
      {loading && !groups.length ? (
        <SkeletonList rows={2} />
      ) : archived.length || error ? null : (
        <Text tone="muted">{t.groups.archivedEmpty}</Text>
      )}
      {archived.map((g) => (
        <ListRow
          key={g.id}
          label={g.name}
          hint={`${t.groups.kinds[g.kind]} · ${t.groups.members(activeMembers(g).length)}`}
          onPress={() => router.push({ pathname: '/grupos/[id]', params: { id: g.id } })}
        />
      ))}
    </Screen>
  );
}
