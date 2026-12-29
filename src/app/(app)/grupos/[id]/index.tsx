import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BrandIcon } from '@/components/BrandIcon';
import { ExpenseRow } from '@/components/ExpenseRow';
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
  SkeletonList,
  ScreenSkeleton,
  Text,
  TextField,
  useWide,
} from '@/components/ui';
import type { CurrencyCode } from '@/domain';
import { groupMarkState, ringSize, useMarkSize } from '@/components/brand';
import { useDiscreet } from '@/lib/discreet';
import { useLedger } from '@/features/expenses/hooks';
import { waitsForMe } from '@/features/expenses/agreement';
import { useAgreement } from '@/features/expenses/useAgreement';
import { needsMyDecision, netOf } from '@/features/expenses/rules';
import { addMemberWithoutAccount, groupErrorMessage } from '@/features/groups/api';
import { useGroup } from '@/features/groups/hooks';
import { GroupMark } from '@/features/ledger/GroupMark';
import { nextStep } from '@/features/ledger/nextStep';
import { JoinRequests } from '@/features/groups/JoinRequests';
import { roleLabel } from '@/features/groups/kinds';
import { activeMembers, canWrite, isAdminRole, myMember, sortMembers } from '@/features/groups/rules';
import type { Member } from '@/features/groups/types';
import { useReportChannel } from '@/features/reports/api';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { fonts, space, touchTarget, useTheme } from '@/theme';
import { awaitingMe } from '@/features/expenses/bulk';
import { useGroupBilling } from '@/features/billing/hooks';
import { daysLeft, offersPass } from '@/features/billing/plans';
import { useStopped } from '@/features/expenses/useStopped';
import { groupExpenses } from '@/features/expenses/groupExpenses';
import { monthTitle } from '@/features/planning/format';
import { OfflineNotice } from '@/components/OfflineNotice';

/** Los gastos que caben de un vistazo; el resto, a un toque. */
const PREVIEW = 6;
/** Con historiales largos, la lista crece por tramos: pintar miles de filas de golpe congela el móvil. */
const STEP = 100;

function memberHint(m: Member, me: Member | null) {
  return [m.id === me?.id ? t.groups.you : null, roleLabel(m.role), m.user_id ? null : t.groups.noAccount]
    .filter(Boolean)
    .join(' · ');
}

export default function GroupDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, isGuest } = useAuth();
  const userId = session?.user.id ?? null;
  const { data: group, loading, error, reload, offlineSince } = useGroup(id);
  const ledger = useLedger(id, { glance: true });
  const { agreement, later } = useAgreement(id);
  const discreet = useDiscreet();
  const { colors } = useTheme();
  const size = useMarkSize(300);
  const wide = useWide();
  const channel = useReportChannel();
  const [shown, setShown] = useState(PREVIEW);
  const [guest, setGuest] = useState(false);
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const stopped = useStopped(id, group?.members);
  const billing = useGroupBilling(id);

  if (loading && !group) {
    return (
      <Screen>
        <ScreenSkeleton circle={ringSize(size)} />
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
  const names = new Map(group.members.map((m) => [m.id, m.display_name]));
  const myNet = netOf(ledger.data.balances, me?.id);
  const circle = groupMarkState(ledger.data.balances, ledger.data.expenses);
  const step = nextStep(ledger.data.expenses, ledger.data.balances, me?.id);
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
  const waiting = archived ? 0 : awaitingMe(ledger.data.expenses, me?.id).length;
  const trialLeft = daysLeft(billing.entitlement);
  const offer =
    writer && offersPass(billing.config, billing.entitlement, { kind: group.kind, expenses: ledger.data.expenses });
  const blocks = groupExpenses(ledger.data.expenses, me?.id, shown);
  const go =
    (
      to:
        | 'saldos'
        | 'liquidar'
        | 'preaprobaciones'
        | 'recurrentes'
        | 'ajustes'
        | 'invitar'
        | 'buscar'
        | 'revisar'
        | 'acuerdo'
        | 'premium',
    ) =>
    () =>
      router.push({ pathname: `/grupos/[id]/${to}`, params: { id: group.id } });

  const addExpense = writer ? (
    <Button
      label={t.expenses.list.add}
      onPress={() => router.push({ pathname: '/grupos/[id]/gasto/nuevo', params: { id: group.id } })}
    />
  ) : isGuest && !archived ? (
    <Button label={t.guest.toAdd} variant="secondary" onPress={() => router.push('/perfil/crear-cuenta')} />
  ) : null;

  return (
    <Screen wide title={group.name} dock={wide ? null : addExpense}>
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
            <Text variant="display" accessibilityRole="header" numberOfLines={3}>
              {group.name}
            </Text>

            {archived ? <Notice tone="info" message={t.groups.detail.archivedNotice} /> : null}
            {me?.role === 'observer' ? <Notice tone="info" message={t.groups.detail.readOnly} /> : null}
            <Notice message={notice ?? error} />

            {/* Sin saldos cargados no se afirma nada: ni «al día» ni 0,00 €. */}
            {ledger.data.balances.length ? (
              <View style={styles.circle}>
                <GroupMark
                  groupId={group.id}
                  size={size}
                  net={myNet}
                  currency={group.currency as CurrencyCode}
                  step={step}
                  apart={circle.apart}
                  shift={circle.shift}
                  writer={writer}
                  name={(m) => names.get(m) ?? '?'}
                />
              </View>
            ) : ledger.loading ? (
              <View style={{ height: size }} />
            ) : null}

            {/* Quien lo lleva a solas tiene que saber lo que eso vale: nadie más lo ha confirmado. */}
            {group.kind === 'coparentalidad' && me && alone.length && !archived ? (
              <Text variant="caption" tone="muted" style={styles.alone}>
                {t.safety.solo.notice(alone.map((m) => m.display_name).join(', '))}
              </Text>
            ) : null}

            {wide ? addExpense : null}
            {admin && members.length < 2 ? (
              <Button label={t.groups.detail.invite} variant="secondary" onPress={go('invitar')} />
            ) : null}
          </>
        }>
        <Notice message={ledger.error} />
        {ledger.error ? <Button label={t.common.retry} variant="ghost" onPress={() => void ledger.reload()} /> : null}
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
        <Section label={`${t.expenses.list.title} · ${ledger.data.expenses.length}`}>
          {ledger.loading && ledger.data.expenses.length === 0 ? (
            <SkeletonList rows={3} />
          ) : ledger.data.expenses.length === 0 ? (
            // Si no se han podido cargar, no se afirma que no haya gastos: el aviso de arriba ya lo explica.
            ledger.error ? null : (
              <Text tone="muted" style={styles.empty}>
                {isGuest ? t.guest.empty : t.expenses.list.empty}
              </Text>
            )
          ) : (
            blocks.map((block) => (
              <View key={block.key}>
                <Text
                  variant="caption"
                  tone={block.key === 'mine' ? 'default' : 'muted'}
                  accessibilityRole="header"
                  style={[styles.month, block.key === 'mine' && styles.mine]}>
                  {block.key === 'mine' ? t.circle.decide : monthTitle(block.key)}
                </Text>
                {block.expenses.map((e) => (
                  <MotionItem key={e.id}>
                    <ExpenseRow
                      expense={e}
                      payerName={names.get(e.payers[0]?.member_id ?? '') ?? '?'}
                      paidByMe={!!me && e.payers[0]?.member_id === me.id}
                      needsMe={needsMyDecision(e, me?.id)}
                      told={block.key === 'mine'}
                      onPress={() =>
                        router.push({
                          pathname: '/grupos/[id]/gasto/[expenseId]',
                          params: { id: group.id, expenseId: e.id },
                        })
                      }
                    />
                    <Rule />
                  </MotionItem>
                ))}
                {block.key === 'mine' && waiting > 1 ? (
                  <Button label={t.expenses.list.review(waiting)} variant="secondary" onPress={go('revisar')} />
                ) : null}
              </View>
            ))
          )}
          {ledger.data.expenses.length > shown ? (
            <Button
              label={ledger.data.expenses.length > PREVIEW + STEP ? t.expenses.list.seeMore : t.expenses.list.seeAll}
              variant="ghost"
              onPress={() => setShown(shown + STEP)}
            />
          ) : null}
          {ledger.data.expenses.length > PREVIEW ? (
            <Button label={t.expenses.list.find} variant="ghost" onPress={go('buscar')} />
          ) : null}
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
            { icon: 'recurrente' as const, label: t.expenses.recurring.title, to: 'recurrentes' as const, on: true },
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
  // El símbolo casi toca los bordes del móvil: es la pantalla, no una pieza dentro de ella.
  circle: { marginHorizontal: -space.sm, alignItems: 'center' },
  alone: { textAlign: 'center' },
  empty: { paddingVertical: space.lg },
  month: { paddingTop: space.lg, paddingBottom: space.xs },
  mine: { fontFamily: fonts.semibold },
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, paddingVertical: space.lg },
  person: { width: 64, alignItems: 'center', gap: space.xs },
  add: { gap: space.md, paddingVertical: space.md },
});
