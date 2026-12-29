import { router, Stack } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { LoadState } from '@/components/LoadState';
import { MovementsDoor } from '@/components/MovementsDoor';
import { Screen } from '@/components/ui';
import { SHOW_MOVEMENTS } from '@/features/bank/available';
import { lastGroup, openExpense, proposeGroup, writableGroups } from '@/features/expenses/entry';
import { useGroups } from '@/features/groups/hooks';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';

/** Lo que abre «+» fuera de un grupo, y la dirección fija para apuntar un gasto: accesos directos de la web instalada y, más adelante, el widget. */
export default function QuickExpense() {
  const { session, isGuest } = useAuth();
  const userId = session?.user.id ?? null;
  const { data: groups, loading, error, reload } = useGroups();
  const gone = useRef(false);
  const writable = writableGroups(groups, userId, isGuest);

  useEffect(() => {
    if (gone.current || !userId || !writable.length) return;
    gone.current = true;
    void lastGroup.get(userId).then((last) => openExpense(proposeGroup(writable, last)!.id, 'shortcut', {}, 'replace'));
  }, [writable, userId]);

  if (writable.length || loading || error)
    return <LoadState loading={!error || writable.length > 0} error={error} onRetry={() => void reload()} backTo="/" />;
  return (
    <View style={styles.fill}>
      <Screen>
        <Stack.Screen options={{ title: t.expenses.form.titleNew }} />
        {isGuest ? (
          <EmptyState
            title={t.guest.title}
            body={t.guest.banner}
            action={{ label: t.guest.toAdd, onPress: () => router.replace('/perfil/crear-cuenta') }}
          />
        ) : (
          <EmptyState
            title={t.groups.emptyTitle}
            body={t.groups.emptyBody}
            action={{ label: t.groups.create, onPress: () => router.replace('/grupos/nuevo') }}
          />
        )}
      </Screen>
      {SHOW_MOVEMENTS && !isGuest ? <MovementsDoor /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
