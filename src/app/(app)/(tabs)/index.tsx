import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { type Pose, RowMark, takeOff } from '@/components/brand';
import { EmptyState } from '@/components/EmptyState';
import { OutboxBanner } from '@/features/expenses/OutboxBanner';
import { ConsentCard } from '@/components/ConsentCard';
import { GuestBanner } from '@/components/GuestBanner';
import { Button, MotionItem, Notice, Rule, Screen, Section, SkeletonList, Text } from '@/components/ui';
import type { CurrencyCode } from '@/domain';
import { lastGroup, openExpense, proposeGroup, writableGroups } from '@/features/expenses/entry';
import { GroupSorter } from '@/features/groups/GroupSorter';
import { useGroups } from '@/features/groups/hooks';
import { pendingInvite } from '@/features/groups/invites';
import { arrange, groupOrder } from '@/features/groups/order';
import { activeMembers, isAdminRole, myMember } from '@/features/groups/rules';
import type { Group } from '@/features/groups/types';
import { totalsByCurrency } from '@/features/ledger/totals';
import { type GroupState, useGroupStates } from '@/features/ledger/useGroupStates';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { filmBridge, filmStore, isNewAccount } from '@/features/film';
import { onboardingStore } from '@/features/onboarding/store';
import { t } from '@/i18n';
import { useMotionAllowed } from '@/lib/motion';
import { useAuth } from '@/lib/auth';
import { fonts, space } from '@/theme';
import { OfflineNotice } from '@/components/OfflineNotice';

/** Lo que se lee de un grupo sin entrar: una frase y, si hay, tu saldo. */
function stateLine(state: GroupState, name: (id: string) => string = String): { line: string; mine: boolean } {
  const c = t.circle;
  const { step } = state;
  if (step.kind === 'decide') return { line: `${c.decide}: ${step.expense.description}`, mine: true };
  if (step.kind === 'settle')
    return { line: step.iPay ? `${c.iPay} ${name(step.to)}` : `${c.paysMe} ${name(step.from)}`, mine: step.iPay };
  if (step.kind === 'waiting') return { line: `${c.waiting}: ${step.expense.description}`, mine: false };
  if (step.kind === 'others') return { line: `${c.others}. ${c.othersTitle}`, mine: false };
  if (step.kind === 'empty') return { line: c.emptyTitle, mine: false };
  return { line: c.squareTitle, mine: false };
}

function GroupRow({ group, state }: { group: Group; state?: GroupState }) {
  const money = useMoney();
  const { hidden } = useDiscreet();
  const n = activeMembers(group).length;
  const ok = useMotionAllowed();
  const pose = useRef<(() => Pose | null) | null>(null);
  const archived = Boolean(group.archived_at);
  const about = [t.groups.kinds[group.kind], t.groups.members(n), archived ? t.groups.archivedBadge : null]
    .filter(Boolean)
    .join(' · ');
  const now = state ? stateLine(state, (id) => group.members.find((m) => m.id === id)?.display_name ?? '?') : null;
  const net = state && state.net !== 0 ? money(Math.abs(state.net), group.currency as CurrencyCode) : null;
  const side = state && state.net !== 0 ? (state.net > 0 ? t.design.inFavor : t.design.toPay) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[group.name, now?.line, net && `${side}: ${net}`, about].filter(Boolean).join('. ')}
      onPress={() => {
        // El símbolo de la fila crece hasta ser el del grupo.
        if (ok && !hidden && state) takeOff(pose.current?.() ?? null, `group:${group.id}`);
        router.push({ pathname: '/grupos/[id]', params: { id: group.id } });
      }}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : archived ? 0.6 : 1 }]}>
      <RowMark
        id={`row:${group.id}`}
        poseRef={pose}
        size={76}
        apart={state ? Math.max(state.step.kind === 'decide' ? 0.6 : 0, state.apart) : 0}
        shift={hidden ? 0 : (state?.shift ?? 0)}
      />
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>
          {group.name}
        </Text>
        <Text variant={now?.mine ? 'bodyStrong' : 'body'} tone={now?.mine ? 'default' : 'muted'} numberOfLines={1}>
          {now?.line ?? about}
        </Text>
        {net ? (
          <Text variant="caption" tone="muted" numberOfLines={1}>
            <Text variant="caption" style={styles.net}>
              {net}
            </Text>
            {` ${side!.toLocaleLowerCase()}`}
          </Text>
        ) : now ? (
          <Text variant="caption" tone="muted">
            {about}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Todo lo tuyo de un vistazo. Solo cuando se ha leído el último grupo: un total a medias engaña. */
function Totals({ groups, states }: { groups: Group[]; states: Record<string, GroupState> }) {
  const money = useMoney();
  if (groups.length < 2 || groups.some((g) => !states[g.id])) return null;
  const parts = totalsByCurrency(groups.map((g) => ({ currency: g.currency, net: states[g.id].net }))).flatMap((x) => [
    x.inFavor ? ([x.inFavor, x.currency, t.design.inFavor] as const) : null,
    x.toPay ? ([x.toPay, x.currency, t.design.toPay] as const) : null,
  ]);
  const shown = parts.filter((x) => x !== null);
  if (!shown.length) return null;
  return (
    <MotionItem>
      <View style={styles.totals}>
        {shown.map(([cents, currency, side]) => (
          <View key={`${currency}-${side}`}>
            <Text variant="heading" style={styles.net}>
              {money(cents, currency as CurrencyCode)}
            </Text>
            <Text variant="caption" tone="muted">
              {side}
            </Text>
          </View>
        ))}
      </View>
    </MotionItem>
  );
}

/** Pestaña Grupos: tus grupos activos primero, después los archivados. */
export default function Groups() {
  const { data: groups, loading, error, reload, offlineSince } = useGroups();

  const { session, isGuest } = useAuth();
  const userId = isGuest ? undefined : session?.user.id;
  const redirected = useRef(false);

  /** `undefined` mientras se lee: así la lista no se ve en un orden y salta a otro. */
  const me = session?.user.id;
  const [order, setOrder] = useState<string[] | null | undefined>(undefined);
  const [sorting, setSorting] = useState(false);
  const [editing, setEditing] = useState(false);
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
  const archived = groups.filter((g) => g.archived_at);
  const states = useGroupStates(groups, session?.user.id);
  // Su orden, si lo ha elegido; si no, primero donde le toca hacer algo.
  const sorted = arrange(active, order ?? null, (g) => Boolean(states[g.id] && stateLine(states[g.id]).mine));

  const saveOrder = (ids: string[] | null) => {
    if (!me) return;
    setOrder(ids);
    setOrderError(null);
    (ids ? groupOrder.set(me, ids) : groupOrder.clear(me)).catch(() => setOrderError(t.groups.order.notSaved));
  };

  const writable = writableGroups(groups, session?.user.id, isGuest);
  const wide = useWindowDimensions().width >= 1024;
  const addExpense = writable.length ? (
    <Button
      label={t.expenses.list.add}
      onPress={async () => {
        const last = userId ? await lastGroup.get(userId) : null;
        openExpense(proposeGroup(writable, last)!.id, 'home');
      }}
    />
  ) : null;

  // Un instante de papel en blanco, que es también el primer fotograma de la película.
  const curtain = order === undefined || first === 'checking' || (first === 'film' && (loading || empty) && !error);
  if (curtain) return <Screen scroll={false}>{null}</Screen>;

  // Ordenar es un momento aparte: solo los nombres, y «Listo».
  if (sorting && active.length > 1)
    return (
      <Screen
        key="ordenar"
        tabbed
        dock={editing ? null : <Button label={t.groups.order.done} onPress={() => setSorting(false)} />}>
        <OfflineNotice since={offlineSince} />
        <Text variant="display" accessibilityRole="header">
          {editing ? t.groups.order.renameTitle : t.groups.order.title}
        </Text>
        {editing ? null : <Text tone="muted">{t.groups.order.hint}</Text>}
        <Notice message={orderError} />
        <GroupSorter
          groups={sorted}
          canRename={(g) => !isGuest && isAdminRole(myMember(g, me)?.role)}
          onOrder={saveOrder}
          onRenamed={reload}
          onEditing={setEditing}
        />
        {order && !editing ? (
          <Button label={t.groups.order.auto} variant="ghost" onPress={() => saveOrder(null)} />
        ) : null}
      </Screen>
    );

  return (
    <Screen tabbed dock={wide ? null : addExpense}>
      <OfflineNotice since={offlineSince} />
      <View style={styles.head}>
        <Text variant="display" accessibilityRole="header" style={styles.title}>
          {t.groups.title}
        </Text>
        {active.length > 1 ? (
          <Button
            label={t.groups.order.open}
            variant="ghost"
            style={styles.sort}
            onPress={() => {
              setEditing(false);
              setSorting(true);
            }}
          />
        ) : null}
      </View>
      <Totals groups={sorted} states={states} />
      {wide ? addExpense : null}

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
        <View>
          {sorted.map((g) => (
            <MotionItem key={g.id}>
              <Rule />
              <GroupRow group={g} state={states[g.id]} />
            </MotionItem>
          ))}
          <Rule />
        </View>
      )}

      {groups.length ? (
        <Button
          label={t.groups.create}
          variant={addExpense ? 'secondary' : 'primary'}
          onPress={() => router.push('/grupos/nuevo')}
        />
      ) : null}
      <Button label={t.groups.joinWithLink} variant="ghost" onPress={() => router.push('/grupos/unirse')} />
      {/* Lo opcional, cuando ya hay un grupo y después de lo importante: nunca en el registro. */}
      {groups.length && !isGuest ? <ConsentCard /> : null}

      {archived.length ? (
        <Section label={t.groups.archived}>
          {archived.map((g) => (
            <MotionItem key={g.id}>
              <GroupRow group={g} />
              <Rule />
            </MotionItem>
          ))}
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 120, paddingVertical: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  title: { flexShrink: 1 },
  sort: { marginRight: -space.xl },
  totals: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xl },
  text: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.6 },
  net: { fontFamily: fonts.semibold, fontVariant: ['tabular-nums'] },
});
