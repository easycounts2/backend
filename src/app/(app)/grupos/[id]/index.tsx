import { type Href, Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { BrandIcon } from '@/components/BrandIcon';
import { LoadState } from '@/components/LoadState';
import { OutboxBanner } from '@/features/expenses/OutboxBanner';
import {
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
  useWide,
} from '@/components/ui';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { openExpense } from '@/features/expenses/entry';
import { useLedger } from '@/features/expenses/hooks';
import { waitsForMe } from '@/features/expenses/agreement';
import { useAgreement } from '@/features/expenses/useAgreement';
import { isoDate } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { Cards } from '@/features/home/Cards';
import { inPeriod, monthReceipts, newestFirst, shiftMonth, totals } from '@/features/home/month';
import { Panel, panelHead } from '@/features/home/panels';
import { ExpenseLine, Faces, MonthNav, TabStrip } from '@/features/home/parts';
import { type CardKey, type PanelKey, type TabKey, templateOf } from '@/features/home/template';
import { useExtras } from '@/features/home/useExtras';
import { closing, dayWords, headline, monthHead, monthName, partLabel, receiptsHead } from '@/features/home/words';
import { JoinRequests } from '@/features/groups/JoinRequests';
import { activeMembers, canWrite, isAdminRole, myMember, sortMembers } from '@/features/groups/rules';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { radius, space, touchTarget, useTheme } from '@/theme';
import { stoppedBy } from '@/features/expenses/recurring';
import { monthOf } from '@/features/planning/rules';
import { OfflineNotice } from '@/components/OfflineNotice';

/** Los últimos gastos que caben de un vistazo; el resto, en su pantalla. */
const LATEST = 3;
const LATEST_WIDE = 6;
/** Hasta dónde se miran los recibos: más allá, uno fijo es una suposición. */
const AHEAD = 12;

/**
 * Portada de un grupo: el periodo en una frase, cuatro tarjetas y lo último. La forma es la misma para todos;
 * las tarjetas de cada tipo están en `features/home/template.ts`. Todo lo demás del grupo, en «Más».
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
  const today = isoDate();
  const current = monthOf(today);
  const [month, setMonth] = useState(current);
  const extras = useExtras(group, isGuest);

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
  const { tabs } = template;
  // Direcciones de antes, cuando esto eran pestañas: siguen llevando a su sitio.
  const moved: Record<string, Href> = {
    balances: { pathname: '/grupos/[id]/saldos', params: { id: group.id } },
    report: { pathname: '/grupos/[id]/informe', params: { id: group.id } },
    budget: { pathname: '/grupos/[id]/presupuesto', params: { id: group.id } },
  };
  if (ver && ver in moved) return <Redirect href={moved[ver]} />;
  const part = template.more.find((k) => k === ver);
  if (part)
    return <Redirect href={{ pathname: '/grupos/[id]/parte/[parte]', params: { id: group.id, parte: part } }} />;
  const tab: TabKey = tabs.find((k) => k === ver) ?? 'now';
  const openTab = (k: TabKey) => {
    // En «Recibos» se puede mirar hacia delante; en «Gastos», no hay nada que ver ahí.
    setMonth(current);
    router.setParams({ ver: k === 'now' ? undefined : k });
  };
  const openPart = (parte: PanelKey) => () =>
    router.push({ pathname: '/grupos/[id]/parte/[parte]', params: { id: group.id, parte } });
  const byMonth = template.period === 'month';
  const past = byMonth && tab === 'now' && month !== current;
  const show = (cents: number) => money(cents, group.currency);
  const period = inPeriod(ledger.data.expenses, byMonth ? month : null).sort(newestFirst);
  const sum = totals(period, me?.id);
  // Lo último, sea del mes que sea: el día 1 la portada no se queda en blanco.
  const latest = past ? period : [...ledger.data.expenses].sort(newestFirst);
  const ready = !ledger.loading || ledger.data.expenses.length > 0;
  const undecided = ledger.data.expenses.some((e) => e.status === 'pending' || e.status === 'disputed');
  const stopped = (extras.data.rules ?? []).filter((r) => stoppedBy(r, group.members)).length;
  const go =
    (to: 'saldos' | 'preaprobaciones' | 'recurrentes' | 'invitar' | 'acuerdo' | 'informe' | 'presupuesto' | 'mas') =>
    () =>
      router.push({ pathname: `/grupos/[id]/${to}`, params: { id: group.id } });

  const toExpenses = () =>
    router.push({ pathname: '/grupos/[id]/gastos', params: { id: group.id, ...(past ? { mes: month } : {}) } });
  const cards: Record<CardKey, () => void> = {
    decide: toExpenses,
    receipt: tabs.includes('receipts') ? () => openTab('receipts') : go('recurrentes'),
    review: openPart('review'),
    goal: openPart('goals'),
    permissions: go('preaprobaciones'),
    report: go('informe'),
    balances: go('saldos'),
    budget: go('presupuesto'),
    share: go('saldos'),
    day: openPart('days'),
    last: openPart('days'),
    spend: openPart('spend'),
  };
  const reloadAll = async () => {
    await Promise.all([ledger.reload(), extras.reload()]);
  };
  // «Tú y Alex» solo cuando sois dos y es cosa de los dos; en lo demás manda el nombre del grupo.
  const pair =
    group.kind === 'pareja' && others.length === 1 && me ? t.home.youAnd(others[0].display_name) : group.name;
  const state = closing(group.kind, ledger.data.balances, me?.id, nameOf, show, undecided);
  const live = new Set(members.map((m) => m.id));
  const head =
    tab === 'agreement'
      ? panelHead(tab, current, others.length === 1, group.kind)
      : tab === 'receipts' && ready && extras.data.rules
        ? receiptsHead(
            monthReceipts(extras.data.rules, ledger.data.expenses, live, me?.id, month).coming,
            {
              me: me?.id,
              month,
              current,
              only: others.length === 1 ? others[0].display_name : null,
              any: extras.data.rules.length > 0,
            },
            show,
          )
        : null;

  return (
    <Screen wide title={group.name}>
      <Stack.Screen
        options={{
          title: group.name,
          headerRight: () => (
            <View style={styles.tools}>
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
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.home.more.title}
                onPress={go('mas')}
                style={({ pressed }) => [
                  styles.more,
                  { borderColor: colors.border, backgroundColor: colors.surface, opacity: pressed ? 0.6 : 1 },
                ]}>
                <Text variant="bodyStrong">{t.home.more.open}</Text>
              </Pressable>
            </View>
          ),
        }}
      />
      <Columns
        lead={
          <>
            <OfflineNotice since={ledger.offlineSince ?? offlineSince} />
            <View style={styles.eyebrow}>
              <Text variant="label" tone="muted" style={styles.flex} numberOfLines={2}>
                {pair}
              </Text>
              {me ? <Faces names={[t.groups.you, ...others.map((m) => m.display_name)]} /> : null}
            </View>
            <TabStrip
              tabs={tabs.map((key) => ({ key, label: partLabel(group.kind, key) }))}
              open={tab}
              onOpen={openTab}
            />

            {archived ? <Notice tone="info" message={t.groups.detail.archivedNotice} /> : null}
            {me?.role === 'observer' ? <Notice tone="info" message={t.groups.detail.readOnly} /> : null}
            <Notice message={error} />

            {tab !== 'now' ? (
              <View style={styles.words}>
                {tab === 'receipts' ? (
                  <MonthNav
                    label={monthHead(month, today)}
                    onPrev={() => setMonth(shiftMonth(month, -1))}
                    onNext={month < shiftMonth(current, AHEAD) ? () => setMonth(shiftMonth(month, 1)) : undefined}
                  />
                ) : null}
                {head ? (
                  <>
                    <Text variant={big} accessibilityRole="header">
                      {head.head}
                    </Text>
                    {head.intro ? <Text tone="muted">{head.intro}</Text> : null}
                  </>
                ) : extras.loading || !ready ? (
                  <Skeleton width="85%" height={74} round={12} />
                ) : null}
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
            part={tab}
            group={group}
            ledger={ledger.data}
            extras={extras.data}
            loading={!ready || extras.loading}
            agreement={agreement}
            members={members}
            me={me}
            writer={writer}
            month={month}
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  tools: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginRight: space.lg },
  more: {
    minWidth: touchTarget,
    minHeight: touchTarget,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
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
});
