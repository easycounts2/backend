import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Columns, Notice, Screen, Text } from '@/components/ui';
import { useLedger } from '@/features/expenses/hooks';
import { isoDate } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { activeMembers, canWrite, myMember, sortMembers } from '@/features/groups/rules';
import { Panel, panelHead } from '@/features/home/panels';
import { templateOf } from '@/features/home/template';
import { useExtras } from '@/features/home/useExtras';
import { partLabel } from '@/features/home/words';
import { monthOf } from '@/features/planning/rules';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';

/** Una parte del grupo a pantalla completa: repaso, metas, hijos, día a día o en qué se va. */
export default function GroupPart() {
  const { id, parte } = useLocalSearchParams<{ id: string; parte: string }>();
  const { session, isGuest } = useAuth();
  const { data: group, loading, error, reload, offlineSince } = useGroup(id);
  const ledger = useLedger(id, { glance: true });
  const extras = useExtras(group, isGuest);
  if (!group) return <LoadState loading={loading} error={error} onRetry={() => void reload()} />;

  // Las metas las apunta cada persona con su cuenta: sin cuenta no hay nada que enseñar ahí.
  const part = templateOf(group.kind).more.find((k) => k === parte && !(isGuest && k === 'goals'));
  if (!part) return <Redirect href={{ pathname: '/grupos/[id]', params: { id } }} />;

  const today = isoDate();
  const month = monthOf(today);
  const me = myMember(group, session?.user.id ?? null);
  const members = sortMembers(activeMembers(group));
  const two = members.filter((m) => m.role !== 'observer').length === 2;
  const { head, intro } = panelHead(part, month, two, group.kind);
  const title = partLabel(group.kind, part);
  return (
    <Screen wide title={title}>
      <Stack.Screen options={{ title }} />
      <Columns
        lead={
          <>
            <OfflineNotice since={ledger.offlineSince ?? offlineSince} />
            <View style={styles.words}>
              <Text variant="label" tone="muted">
                {group.name}
              </Text>
              <Text variant="display" accessibilityRole="header">
                {head}
              </Text>
              <Text tone="muted">{intro}</Text>
            </View>
            <Notice message={ledger.error} />
          </>
        }>
        <Panel
          part={part}
          group={group}
          ledger={ledger.data}
          extras={extras.data}
          loading={(ledger.loading && !ledger.data.expenses.length) || extras.loading}
          agreement={null}
          members={members}
          me={me}
          writer={canWrite(me?.role, isGuest) && !group.archived_at}
          month={month}
          today={today}
          reload={async () => {
            await Promise.all([ledger.reload(), extras.reload()]);
          }}
        />
      </Columns>
    </Screen>
  );
}

const styles = StyleSheet.create({ words: { gap: space.sm } });
