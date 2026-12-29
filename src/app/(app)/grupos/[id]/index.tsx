import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { BrandIcon } from '@/components/BrandIcon';
import { LoadState } from '@/components/LoadState';
import { OutboxBanner } from '@/features/expenses/OutboxBanner';
import {
  Avatar,
  Button,
  Columns,
  ListRow,
  MotionItem,
  Notice,
  Rule,
  Screen,
  Section,
  Skeleton,
  SkeletonList,
  Text,
  TextField,
  useWide,
} from '@/components/ui';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { openExpense } from '@/features/expenses/entry';
import { useLedger } from '@/features/expenses/hooks';
import { waitsForMe } from '@/features/expenses/agreement';
import { useAgreement } from '@/features/expenses/useAgreement';
import { isoDate } from '@/features/expenses/rules';
import { addMemberWithoutAccount, groupErrorMessage } from '@/features/groups/api';
import { useGroup } from '@/features/groups/hooks';
import { Cards } from '@/features/home/Cards';
import { inPeriod, newestFirst, shiftMonth, totals } from '@/features/home/month';
import { Panel, panelHead } from '@/features/home/panels';
import { ExpenseLine, Faces, MonthNav, TabStrip } from '@/features/home/parts';
import { type CardKey, type TabKey, templateOf } from '@/features/home/template';
import { useExtras } from '@/features/home/useExtras';
import { closing, dayWords, headline, monthHead, monthName } from '@/features/home/words';
import { JoinRequests } from '@/features/groups/JoinRequests';
import { roleLabel } from '@/features/groups/kinds';
import { activeMembers, canWrite, isAdminRole, myMember, sortMembers } from '@/features/groups/rules';
import type { Member } from '@/features/groups/types';
import { useReportChannel } from '@/features/reports/api';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { space, touchTarget, useTheme } from '@/theme';
import { useGroupBilling } from '@/features/billing/hooks';
import { daysLeft, offersPass } from '@/features/billing/plans';
import { stoppedBy } from '@/features/expenses/recurring';
import { monthOf } from '@/features/planning/rules';
import { OfflineNotice } from '@/components/OfflineNotice';

/** Los últimos gastos que caben de un vistazo; el resto, en su pantalla. */
const LATEST = 3;
const LATEST_WIDE = 6;

function memberHint(m: Member, me: Member | null) {
  return [m.id === me?.id ? t.groups.you : null, roleLabel(m.role), m.user_id ? null : t.groups.noAccount]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Portada de un grupo: el periodo en una frase, cuatro tarjetas y lo último. La forma es la misma para todos;
 * qué pestañas y qué tarjetas lleva cada tipo está en `features/home/template.ts`.
 */
export default function GroupDetail() {
  const { id, ver } = useLocalSearchParams<{ id: string; ver?: string }>();
  const { session, isGuest } = useAuth();
  const userId = session?.user.id ?? null;
  const { data: group, loading, error, reload, offlineSince } = useGroup(id);
  const ledger = useLedger(id, { glance: true });
  const { agreement, later } = useAgreement(id);
  const discreet = useDiscreet();
  const { colors } = useTheme();
  const money = useMoney();
  const wide = useWide();
  // En una pantalla de 320 px el titular grande se come la portada.
  const big = useWindowDimensions().width < 360 ? 'title' : 'display';
  const channel = useReportChannel();
  const today = isoDate();
  const current = monthOf(today);
  const [month, setMonth] = useState(current);
  const [guest, setGuest] = useState(false);
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const extras = useExtras(group, isGuest);
  const billing = useGroupBilling(id);

  if (loading && !group) {
    return (
      <Screen>
        <View style={styles.loading} accessibilityRole="progressbar" accessibilityLabel={t.common.loading}>
          <Skeleton width="50%" height={16} />
          <Skeleton height={touchTarget} />
          <Skeleton width="85%" height={72} round={12} />
          <Skeleton height={276} round={28} />
        </View>
        <SkeletonList rows={3} />
      </Screen>
    );
  }
  if (!group) {
    return <LoadState loading={false} error={error} onRetry={() => void reload()} />;
  }

  const me = myMember(group, userId);
  const archived = Boolean(group.archived_at);
  const admin = isAdminRole(me?.role) && !archived;
  const writer = canWrite(me?.role, isGuest) && !archived;
  const members = sortMembers(activeMembers(group));
  const others = members.filter((m) => m.id !== me?.id && m.role !== 'observer');
  const alone = others.every((m) => !m.user_id) ? others : [];
  const nameOf = (memberId: string) => group.members.find((m) => m.id === memberId)?.display_name ?? '?';
  const template = templateOf(group.kind);
  // Las metas las apunta cada persona con su cuenta: sin cuenta no hay nada que enseñar ahí.
  const tabs = template.tabs.filter((k) => !(isGuest && k === 'goals'));
  const tab: TabKey = tabs.find((k) => k === ver) ?? 'now';
  const openTab = (k: TabKey) => router.setParams({ ver: k === 'now' ? undefined : k });
  const byMonth = template.period === 'month';
  const past = byMonth && month !== current;
  const show = (cents: number) => money(cents, group.currency);
  const period = inPeriod(ledger.data.expenses, byMonth ? month : null).sort(newestFirst);
  const sum = totals(period, me?.id);
  // Lo último, sea del mes que sea: el día 1 la portada no se queda en blanco.
  const latest = past ? period : [...ledger.data.expenses].sort(newestFirst);
  const ready = !ledger.loading || ledger.data.expenses.length > 0;
  const undecided = ledger.data.expenses.some((e) => e.status === 'pending' || e.status === 'disputed');
  const stopped = (extras.data.rules ?? []).filter((r) => stoppedBy(r, group.members)).length;
  const pendingPre = ledger.data.preapprovals.filter((p) => p.status === 'pending').length;
  async function add() {
    if (!newName.trim()) return;
    setAdding(true);
    setNotice(null);
    try {
      const memberId = await addMemberWithoutAccount(group!.id, newName.trim());
      setNewName('');
      await Promise.all([reload(), ledger.reload()]);
      // Su ficha explica que hay que decírselo, y trae el mensaje escrito.
      if (channel?.open)
        router.push({ pathname: '/grupos/[id]/miembro/[memberId]', params: { id: group!.id, memberId } });
    } catch (e) {
      setNotice(groupErrorMessage(e));
    } finally {
      setAdding(false);
    }
  }

  /** Quien solo mira también puede denunciar a alguien. */
  const openable = writer || Boolean(channel?.open);
  const trialLeft = daysLeft(billing.entitlement);
  const offer =
    writer && offersPass(billing.config, billing.entitlement, { kind: group.kind, expenses: ledger.data.expenses });
  const go =
    (
      to:
        | 'saldos'
        | 'liquidar'
        | 'preaprobaciones'
        | 'recurrentes'
        | 'ajustes'
        | 'invitar'
        | 'calendario'
        | 'acuerdo'
        | 'premium',
    ) =>
    () =>
      router.push({ pathname: `/grupos/[id]/${to}`, params: { id: group.id } });

  const toExpenses = () =>
    router.push({ pathname: '/grupos/[id]/gastos', params: { id: group.id, ...(past ? { mes: month } : {}) } });
  const cards: Record<CardKey, () => void> = {
    decide: toExpenses,
    receipt: tabs.includes('receipts') ? () => openTab('receipts') : go('calendario'),
    review: () => openTab('review'),
    goal: () => openTab('goals'),
    permissions: go('preaprobaciones'),
    report: () => openTab('report'),
    balances: () => openTab('balances'),
    budget: () => openTab('budget'),
    share: go('saldos'),
    day: () => openTab('days'),
    last: () => openTab('days'),
    spend: () => openTab('spend'),
  };
  const reloadAll = async () => {
    await Promise.all([ledger.reload(), extras.reload()]);
  };
  // «Tú y Alex» solo cuando sois dos y es cosa de los dos; en lo demás manda el nombre del grupo.
  const pair =
    group.kind === 'pareja' && others.length === 1 && me ? t.home.youAnd(others[0].display_name) : group.name;
  const [, monthNo, dayNo] = today.split('-').map(Number);
  const label = (k: TabKey) =>
    k === 'days' && group.kind === 'amigos'
      ? t.home.outings.tab
      : k !== 'now'
        ? t.home.tabs[k]
        : byMonth
          ? t.home.tabs.now
          : (t.home.nowOf[group.kind] ?? t.home.nowAll);
  const state = closing(group.kind, ledger.data.balances, me?.id, nameOf, show, undecided);
  const head = tab === 'now' ? null : panelHead(tab, current, others.length === 1, group.kind);

  return (
    <Screen wide title={group.name}>
      <Stack.Screen
        options={{
          title: group.name,
          headerRight: () => (
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: discreet.hidden }}
              aria-checked={discreet.hidden}
              accessibilityLabel={t.design.discreet}
              onPress={discreet.toggle}
              hitSlop={8}
              style={styles.veil}>
              <BrandIcon name={discreet.hidden ? 'privado' : 'abierto'} color={colors.text} />
            </Pressable>
          ),
        }}
      />
      <Columns
        lead={
          <>
            <OfflineNotice since={ledger.offlineSince ?? offlineSince} />
            <View style={styles.eyebrow}>
              <Text variant="label" tone="muted" style={styles.flex} numberOfLines={2}>
                {`${pair} · ${dayNo} ${t.home.monthsShort[monthNo - 1]}`}
              </Text>
              {me ? <Faces names={[t.groups.you, ...others.map((m) => m.display_name)]} /> : null}
            </View>
            <TabStrip tabs={tabs.map((key) => ({ key, label: label(key) }))} open={tab} onOpen={openTab} />

            {archived ? <Notice tone="info" message={t.groups.detail.archivedNotice} /> : null}
            {me?.role === 'observer' ? <Notice tone="info" message={t.groups.detail.readOnly} /> : null}
            <Notice message={notice ?? error} />

            {head ? (
              <View style={styles.words}>
                <Text variant={big} accessibilityRole="header">
                  {head.head}
                </Text>
                <Text tone="muted">{head.intro}</Text>
              </View>
            ) : (
              <>
                <View style={styles.words}>
                  {byMonth ? (
                    <MonthNav
                      label={monthHead(month, today)}
                      onPrev={() => setMonth(shiftMonth(month, -1))}
                      onNext={past ? () => setMonth(shiftMonth(month, 1)) : undefined}
                    />
                  ) : null}
                  {/* Sin datos cargados no se afirma nada: ni «al día» ni 0,00 €. */}
                  {ready && !(ledger.error && !ledger.data.expenses.length) ? (
                    <>
                      <Text variant={big} accessibilityRole="header">
                        {headline(group.kind, sum, show, past ? month : null, !byMonth)}
                      </Text>
                      {state && !past && ledger.data.expenses.length ? <Text tone="muted">{state}</Text> : null}
                    </>
                  ) : ledger.error ? null : (
                    <Skeleton width="85%" height={74} round={12} />
                  )}
                </View>
                {past || ledger.error ? null : (
                  <Cards
                    keys={isGuest ? template.cards.map((k) => (k === 'goal' ? 'share' : k)) : template.cards}
                    loading={!ready || extras.loading}
                    onOpen={(k) => cards[k]()}
                    group={group}
                    ledger={ledger.data}
                    extras={extras.data}
                    me={me?.id}
                    userId={userId}
                    today={today}
                    month={current}
                    money={show}
                    nameOf={nameOf}
                  />
                )}
              </>
            )}

            {/* Quien lo lleva a solas tiene que saber lo que eso vale: nadie más lo ha confirmado. */}
            {tab === 'now' && group.kind === 'coparentalidad' && me && alone.length && !archived ? (
              <Text variant="caption" tone="muted" style={styles.alone}>
                {t.safety.solo.notice(alone.map((m) => m.display_name).join(', '))}
              </Text>
            ) : null}

            {isGuest && !archived && tab === 'now' ? (
              <Button label={t.guest.toAdd} variant="secondary" onPress={() => router.push('/perfil/crear-cuenta')} />
            ) : null}
            {admin && members.length < 2 && tab === 'now' ? (
              <Button label={t.groups.detail.invite} variant="secondary" onPress={go('invitar')} />
            ) : null}
          </>
        }>
        {tab === 'now' ? null : (
          <Panel
            tab={tab}
            group={group}
            ledger={ledger.data}
            extras={extras.data}
            loading={!ready || extras.loading}
            agreement={agreement}
            members={members}
            me={me}
            writer={writer}
            month={current}
            today={today}
            reload={reloadAll}
          />
        )}
        {tab === 'now' ? (
          <>
            <Notice message={ledger.error} />
            {ledger.error ? (
              <Button label={t.common.retry} variant="ghost" onPress={() => void ledger.reload()} />
            ) : null}
            {admin ? <JoinRequests group={group} onChange={reload} /> : null}
            {!archived && !later && waitsForMe(agreement, me?.id) ? (
              <View>
                <Notice tone="info" message={t.expenses.agreement.banner} />
                <Button label={t.expenses.agreement.see} variant="ghost" onPress={go('acuerdo')} />
              </View>
            ) : null}
            <OutboxBanner groupId={group.id} />
            {stopped && writer ? (
              <View>
                <Notice tone="info" message={t.expenses.list.stopped(stopped)} />
                <Button label={t.expenses.list.stoppedSee} variant="ghost" onPress={go('recurrentes')} />
              </View>
            ) : null}
            {ready && !ledger.error && !ledger.data.expenses.length && writer ? (
              <Section label={t.home.start}>
                {t.home.starters[group.kind].map((what) => (
                  <Fragment key={what}>
                    <ListRow label={what} onPress={() => openExpense(group.id, 'search', { description: what })} />
                    <Rule />
                  </Fragment>
                ))}
              </Section>
            ) : null}
            <Section
              label={past ? t.home.monthExpenses(monthName(month)) : t.home.latest}
              action={
                ledger.data.expenses.length ? (
                  <Pressable accessibilityRole="link" onPress={toExpenses} style={styles.all}>
                    <Text variant="caption" style={styles.link}>
                      {t.home.seeAll}
                    </Text>
                  </Pressable>
                ) : null
              }>
              {!ready ? (
                <SkeletonList rows={3} />
              ) : latest.length === 0 ? (
                // Si no se han podido cargar, no se afirma que no haya gastos: el aviso de arriba ya lo explica.
                ledger.error ? null : (
                  <Text tone="muted" style={styles.empty}>
                    {isGuest ? t.guest.empty : ledger.data.expenses.length ? t.home.list.none : t.expenses.list.empty}
                  </Text>
                )
              ) : (
                latest.slice(0, wide ? LATEST_WIDE : LATEST).map((e) => {
                  const payer = e.payers[0]?.member_id;
                  return (
                    <MotionItem key={e.id}>
                      <ExpenseLine
                        expense={e}
                        me={me?.id}
                        detail={`${dayWords(e.spent_at, today)} · ${
                          payer && payer === me?.id
                            ? t.expenses.list.paidByYou.toLowerCase()
                            : t.expenses.list.paidBy(nameOf(payer ?? '')).replace(/^./, (x) => x.toLowerCase())
                        }`}
                        onPress={() =>
                          router.push({
                            pathname: '/grupos/[id]/gasto/[expenseId]',
                            params: { id: group.id, expenseId: e.id },
                          })
                        }
                      />
                      <Rule />
                    </MotionItem>
                  );
                })
              )}
            </Section>

            <Section label={`${t.groups.detail.members} · ${members.length}`}>
              <View style={styles.people}>
                {members.map((m) => (
                  <Pressable
                    key={m.id}
                    accessibilityRole={openable ? 'button' : undefined}
                    accessibilityLabel={`${m.display_name}. ${memberHint(m, me)}`}
                    disabled={!openable}
                    onPress={() =>
                      router.push({
                        pathname: '/grupos/[id]/miembro/[memberId]',
                        params: { id: group.id, memberId: m.id },
                      })
                    }
                    style={({ pressed }) => [styles.person, { opacity: pressed ? 0.6 : 1 }]}>
                    <Avatar name={m.display_name} size={52} />
                    <Text variant="caption" numberOfLines={1}>
                      {m.id === me?.id ? t.groups.you : m.display_name}
                    </Text>
                    {m.user_id ? null : (
                      <Text variant="caption" tone="muted" numberOfLines={1}>
                        {t.groups.noAccount}
                      </Text>
                    )}
                  </Pressable>
                ))}
              </View>
            </Section>

            <Section label={t.groups.detail.more}>
              {[
                { icon: 'reparto' as const, label: t.expenses.balances.seeDetail, to: 'saldos' as const, on: true },
                { icon: 'acuerdo' as const, label: t.expenses.balances.settle, to: 'liquidar' as const, on: writer },
                {
                  icon: 'aprobar' as const,
                  label: t.expenses.preapprovals.title,
                  to: 'preaprobaciones' as const,
                  on: group.requires_approval,
                  hint: pendingPre > 0 ? `${t.expenses.preapprovals.status.pending} · ${pendingPre}` : undefined,
                },
                {
                  icon: 'recurrente' as const,
                  label: t.expenses.recurring.title,
                  to: 'recurrentes' as const,
                  on: true,
                },
                {
                  icon: 'grupo' as const,
                  label: t.groups.detail.invite,
                  to: 'invitar' as const,
                  on: admin && members.length > 1,
                },
                { icon: 'informe' as const, label: t.groups.detail.settings, to: 'ajustes' as const, on: Boolean(me) },
              ]
                .filter((x) => x.on)
                .map((x) => (
                  <Fragment key={x.to}>
                    <ListRow icon={x.icon} label={x.label} hint={x.hint} onPress={go(x.to)} />
                    <Rule />
                  </Fragment>
                ))}
              {/* El pase, al final y solo cuando la app ya ha servido para algo. */}
              {offer ? (
                <>
                  <ListRow
                    icon="ticket"
                    label={t.premium.title}
                    hint={trialLeft > 0 ? t.premium.offerTrial(trialLeft) : t.premium.offer}
                    onPress={go('premium')}
                  />
                  <Rule />
                </>
              ) : null}
              {writer && !guest ? (
                <ListRow icon="hijos" label={t.groups.detail.addWithoutAccount} onPress={() => setGuest(true)} />
              ) : null}
              {writer && guest ? (
                <View style={styles.add}>
                  <TextField
                    label={t.groups.detail.addWithoutAccount}
                    hint={t.groups.detail.addWithoutAccountHint}
                    placeholder={t.groups.detail.addPlaceholder}
                    value={newName}
                    onChangeText={setNewName}
                    maxLength={60}
                    autoFocus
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
                </View>
              ) : null}
            </Section>
          </>
        ) : null}
      </Columns>
    </Screen>
  );
}

const styles = StyleSheet.create({
  veil: {
    width: touchTarget,
    height: touchTarget,
    marginRight: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loading: { gap: space.xl },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 36 },
  flex: { flex: 1 },
  words: { gap: space.sm },
  all: { minHeight: touchTarget, marginVertical: -space.md, justifyContent: 'center', paddingLeft: space.md },
  link: { textDecorationLine: 'underline' },
  alone: { textAlign: 'center' },
  empty: { paddingVertical: space.lg },
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, paddingVertical: space.lg },
  person: { width: 64, alignItems: 'center', gap: space.xs },
  add: { gap: space.md, paddingVertical: space.md },
});
