import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { OutboxBanner } from '@/features/expenses/OutboxBanner';
import { GuestBanner } from '@/components/GuestBanner';
import { Button, Card, MotionItem, Notice, Screen, SkeletonList, Text } from '@/components/ui';
import { useGroups } from '@/features/groups/hooks';
import { pendingInvite } from '@/features/groups/invites';
import { activeMembers } from '@/features/groups/rules';
import type { Group } from '@/features/groups/types';
import { onboardingStore } from '@/features/onboarding/store';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { radius, space, useTheme } from '@/theme';
import { OfflineNotice } from '@/components/OfflineNotice';
import { useCircleNavigate } from '@/components/brand';

function GroupRow({ group }: { group: Group }) {
  const { colors } = useTheme();
  const n = activeMembers(group).length;
  const archived = Boolean(group.archived_at);
  const circleGo = useCircleNavigate();
  const label = `${group.name}. ${t.groups.kinds[group.kind]}. ${t.groups.members(n)}. ${group.currency}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={archived ? `${label}. ${t.groups.archivedBadge}` : label}
      onPress={(e) => circleGo(() => router.push({ pathname: '/grupos/[id]', params: { id: group.id } }), e)}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.7 : archived ? 0.6 : 1 },
      ]}>
      <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
        <Text variant="heading" tone="primary">
          {group.name.trim().charAt(0).toUpperCase()}
        </Text>
      </View>
      <View style={styles.rowText}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {group.name}
        </Text>
        <Text variant="caption" tone="muted">
          {[t.groups.kinds[group.kind], t.groups.members(n), group.currency, archived ? t.groups.archivedBadge : null]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
      <Text tone="muted" importantForAccessibility="no">
        ›
      </Text>
    </Pressable>
  );
}

/** Pestaña Grupos: tus grupos activos primero, después los archivados. */
export default function Groups() {
  const { data: groups, loading, error, reload, offlineSince } = useGroups();

  const { session, isGuest } = useAuth();
  const userId = isGuest ? undefined : session?.user.id;
  const redirected = useRef(false);

  // Si llegó con un enlace de invitación antes de tener sesión, se retoma aquí.
  useEffect(() => {
    pendingInvite.take().then((token) => {
      if (!token) return;
      redirected.current = true;
      router.push({ pathname: '/unirse/[token]', params: { token } });
    });
  }, []);

  // Sin grupos y sin onboarding hecho en este dispositivo: las tres preguntas (saltables).
  const empty = !loading && !error && groups.length === 0;
  useEffect(() => {
    if (!empty || !userId || redirected.current) return;
    let alive = true;
    void onboardingStore.isDone(userId).then((done) => {
      if (!alive || done || redirected.current) return;
      redirected.current = true;
      router.push('/empezar');
    });
    return () => {
      alive = false;
    };
  }, [empty, userId]);
  const active = groups.filter((g) => !g.archived_at);
  const archived = groups.filter((g) => g.archived_at);

  return (
    <Screen>
      <OfflineNotice since={offlineSince} />
      <View style={styles.header}>
        <Text variant="title" accessibilityRole="header" style={styles.flex}>
          {t.groups.title}
        </Text>
        {groups.length ? (
          <Button label={t.groups.create} variant="secondary" onPress={() => router.push('/grupos/nuevo')} />
        ) : null}
      </View>

      <GuestBanner />
      <OutboxBanner />
      <Notice message={error} />
      {error ? <Button label={t.common.retry} variant="ghost" onPress={() => void reload()} /> : null}

      {loading && !groups.length ? (
        <SkeletonList rows={3} />
      ) : !groups.length && !error ? (
        <EmptyState
          title={t.groups.emptyTitle}
          body={t.groups.emptyBody}
          action={{ label: t.groups.create, onPress: () => router.push('/grupos/nuevo') }}
        />
      ) : (
        <View style={styles.list}>
          {active.map((g) => (
            <MotionItem key={g.id}>
              <GroupRow group={g} />
            </MotionItem>
          ))}
          {archived.length ? (
            <Text variant="label" tone="muted" style={styles.section}>
              {t.groups.archived}
            </Text>
          ) : null}
          {archived.map((g) => (
            <MotionItem key={g.id}>
              <GroupRow group={g} />
            </MotionItem>
          ))}
        </View>
      )}

      <Card style={styles.joinCard}>
        <Button label={t.groups.joinWithLink} variant="ghost" onPress={() => router.push('/grupos/unirse')} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  list: { gap: space.sm },
  section: { marginTop: space.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.md,
    minHeight: 64,
  },
  badge: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 2 },
  joinCard: { padding: space.xs },
});
