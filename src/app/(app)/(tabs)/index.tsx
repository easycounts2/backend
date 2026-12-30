import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { OutboxBanner } from '@/features/expenses/OutboxBanner';
import { GuestBanner } from '@/components/GuestBanner';
import { Button, Columns, MotionItem, Notice, Screen, SkeletonList, Text, useToast } from '@/components/ui';
import { GroupCard } from '@/features/groups/GroupCard';
import { GroupSorter } from '@/features/groups/GroupSorter';
import { kindOptions } from '@/features/groups/kinds';
import { useGroups } from '@/features/groups/hooks';
import { pendingInvite } from '@/features/groups/invites';
import { arrange, groupOrder } from '@/features/groups/order';
import { Overview } from '@/features/groups/Overview';
import { isAdminRole, myMember } from '@/features/groups/rules';
import { type GroupState, useGroupStates } from '@/features/ledger/useGroupStates';
import { filmBridge, filmStore, isNewAccount } from '@/features/film';
import { onboardingStore } from '@/features/onboarding/store';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';
import { OfflineNotice } from '@/components/OfflineNotice';

/** ¿Me toca hacer algo aquí? Esos grupos van primero. */
const myTurn = (s: GroupState | undefined) =>
  s?.step.kind === 'decide' || (s?.step.kind === 'settle' && s.step.iPay) || false;

/** Pestaña Grupos: cómo estás entre todos, lo que te espera y tus grupos activos. Los archivados están en Ajustes; apuntar un gasto, dentro del grupo. */
export default function Groups() {
  const { data: groups, loading, error, reload, offlineSince } = useGroups();

  const toast = useToast();
  const { session, isGuest } = useAuth();
  const userId = isGuest ? undefined : session?.user.id;
  const redirected = useRef(false);

  /** `undefined` mientras se lee: así la lista no se ve en un orden y salta a otro. */
  const me = session?.user.id;
  const [order, setOrder] = useState<string[] | null | undefined>(undefined);
  const [sorting, setSorting] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void (me ? groupOrder.get(me) : Promise.resolve(null)).then((saved) => {
      if (alive) setOrder(saved);
    });
    return () => {
      alive = false;
    };
  }, [me]);

  // Recién registrada, la persona va de la cuenta a la película sin ver pasar esta pantalla.
  const createdAt = session?.user.created_at;
  const [first, setFirst] = useState<'checking' | 'film' | 'no'>('checking');

  // Si llegó con un enlace de invitación antes de tener sesión, se retoma aquí.
  useEffect(() => {
    let alive = true;
    void pendingInvite.take().then(async (token) => {
      if (token) {
        redirected.current = true;
        router.push({ pathname: '/unirse/[token]', params: { token } });
      }
      const known =
        !userId ||
        token ||
        !isNewAccount(createdAt) ||
        (await filmStore.isSeen(userId)) ||
        (await onboardingStore.isDone(userId));
      if (known) filmBridge.clear(); // no va a salir la película: el símbolo del registro se retira
      if (alive) setFirst(known ? 'no' : 'film');
    });
    return () => {
      alive = false;
    };
  }, [userId, createdAt]);
  // Al salir hacia la película queda resuelto: si se vuelve atrás, esta pantalla se ve normal.
  useFocusEffect(useCallback(() => () => setFirst((f) => (f === 'film' ? 'no' : f)), []));

  // Sin grupos y sin haber pasado por «Crear mi primer grupo» en este dispositivo.
  // Se espera siempre a la respuesta del servidor: quien se registró hace un momento en otro
  // dispositivo puede tener ya su grupo. Mientras tanto, el telón tapa esta pantalla.
  const empty = !error && !loading && groups.length === 0;
  useEffect(() => {
    if (!empty || !userId || redirected.current || first === 'checking') return;
    let alive = true;
    void onboardingStore.isDone(userId).then((done) => {
      if (!alive || done || redirected.current) return;
      redirected.current = true;
      router.push(first === 'film' ? '/primer-grupo?pelicula=1' : '/primer-grupo');
    });
    return () => {
      alive = false;
    };
  }, [empty, userId, first]);
  const active = groups.filter((g) => !g.archived_at);
  const { states, ready } = useGroupStates(groups, session?.user.id);
  // Su orden, si lo ha elegido; si no, primero donde le toca hacer algo.
  const sorted = arrange(active, order ?? null, (g) => myTurn(states[g.id]));

  const saveOrder = (ids: string[] | null) => {
    if (!me) return;
    setOrder(ids);
    setOrderError(null);
    (ids ? groupOrder.set(me, ids) : groupOrder.clear(me)).catch(() => setOrderError(t.groups.order.notSaved));
  };

  // Un instante de papel en blanco, que es también el primer fotograma de la película.
  const curtain = order === undefined || first === 'checking' || (first === 'film' && (loading || empty) && !error);
  if (curtain) return <Screen scroll={false}>{null}</Screen>;

  // Editar es un momento aparte: solo los nombres, y «Listo».
  if (sorting && active.length)
    return (
      <Screen
        key="ordenar"
        dock={editing ? null : <Button label={t.groups.order.done} onPress={() => setSorting(false)} />}>
        <OfflineNotice since={offlineSince} />
        <Text variant="display" accessibilityRole="header">
          {editing ?? t.groups.order.title}
        </Text>
        {editing || active.length < 2 ? null : <Text tone="muted">{t.groups.order.hint}</Text>}
        <Notice message={orderError} />
        <GroupSorter
          groups={sorted}
          canRename={(g) => !isGuest && isAdminRole(myMember(g, me)?.role)}
          onOrder={saveOrder}
          onRenamed={reload}
          onEditing={setEditing}
          userId={me ?? null}
          net={(g) => states[g.id]?.net}
          onRemoved={async (g) => {
            await reload();
            if (active.length === 1) setSorting(false);
            toast({ message: t.groups.remove.done(g.name) });
          }}
        />
        {order && !editing ? (
          <Button label={t.groups.order.auto} variant="ghost" onPress={() => saveOrder(null)} />
        ) : null}
      </Screen>
    );

  const notices = (
    <>
      <OfflineNotice since={offlineSince} />
      <GuestBanner />
      <OutboxBanner />
      <Notice message={error} />
      {error ? <Button label={t.common.retry} variant="ghost" onPress={() => void reload()} /> : null}
    </>
  );
  const join = <Button label={t.groups.joinWithLink} variant="ghost" onPress={() => router.push('/grupos/unirse')} />;

  if (!active.length)
    return (
      <Screen>
        <Text variant="display" accessibilityRole="header">
          {t.groups.title}
        </Text>
        {notices}
        {loading ? (
          <SkeletonList rows={3} />
        ) : error ? null : (
          <EmptyState
            title={t.groups.emptyTitle}
            body={t.groups.emptyBody}
            action={{ label: t.groups.create, onPress: () => router.push('/grupos/nuevo') }}
          />
        )}
        {join}
      </Screen>
    );

  return (
    <Screen wide>
      <Columns
        lead={
          <>
            {notices}
            <Overview groups={active} states={states} ready={ready} />
          </>
        }>
        <View style={styles.list}>
          <View style={styles.head}>
            <Text variant="heading" accessibilityRole="header" style={styles.title}>
              {t.groups.title}
            </Text>
            <Button
              label={t.groups.order.open}
              variant="ghost"
              style={styles.sort}
              onPress={() => {
                setEditing(null);
                setSorting(true);
              }}
            />
          </View>
          {sorted.map((g) => (
            <MotionItem key={g.id}>
              <GroupCard group={g} state={states[g.id]} userId={me} />
            </MotionItem>
          ))}
        </View>
        {/* Del tipo al grupo hecho, dos toques: el nombre va propuesto y se puede cambiar. */}
        <View style={styles.list}>
          <Text variant="heading" accessibilityRole="header">
            {t.groups.createAs}
          </Text>
          <View style={styles.kinds}>
            {kindOptions.map((k) => (
              <Button
                key={k.value}
                label={k.label}
                variant="secondary"
                style={styles.kind}
                onPress={() => router.push({ pathname: '/grupos/nuevo', params: { kind: k.value } })}
              />
            ))}
          </View>
          {join}
        </View>
      </Columns>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  title: { flexShrink: 1 },
  // Sin relleno a los lados: queda a ras de la rejilla y cabe junto al título en 320 px.
  sort: { paddingHorizontal: 0 },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  kind: { paddingHorizontal: space.lg },
});
