import { type Href, router, Stack, useLocalSearchParams } from 'expo-router';
import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Avatar, Button, Columns, ListRow, Notice, Rule, Screen, Section, Text, TextField } from '@/components/ui';
import { useGroupBilling } from '@/features/billing/hooks';
import { daysLeft, offersPass } from '@/features/billing/plans';
import { useLedger } from '@/features/expenses/hooks';
import { netOf } from '@/features/expenses/rules';
import { addMemberWithoutAccount, groupErrorMessage } from '@/features/groups/api';
import { useCover } from '@/features/groups/cover';
import { useGroup } from '@/features/groups/hooks';
import { roleLabel } from '@/features/groups/kinds';
import { activeMembers, canWrite, isAdminRole, myMember, sortMembers } from '@/features/groups/rules';
import type { Member } from '@/features/groups/types';
import { type PanelKey, templateOf } from '@/features/home/template';
import { partLabel } from '@/features/home/words';
import { useReportChannel } from '@/features/reports/api';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useMoney } from '@/lib/discreet';
import { space } from '@/theme';

type Place =
  | 'saldos'
  | 'liquidar'
  | 'exportar'
  | 'informe'
  | 'presupuesto'
  | 'estadisticas'
  | 'recurrentes'
  | 'invitar'
  | 'importar'
  | 'premium'
  | 'ajustes';
interface Row {
  label: string;
  hint?: string;
  href: Href;
  on?: boolean;
}

const memberHint = (m: Member, me: Member | null) =>
  [m.id === me?.id ? t.groups.you : null, roleLabel(m.role), m.user_id ? null : t.groups.noAccount]
    .filter(Boolean)
    .join(' · ');

/**
 * Todo lo del grupo que no es del día a día, y cada cosa una sola vez: quién está, cerrar cuentas, mirar con calma y
 * configurar. Lo diario (gastos, recibos y acuerdo) está en las pestañas del grupo.
 */
export default function GroupMore() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, isGuest } = useAuth();
  const { data: group, loading, error, reload } = useGroup(id);
  const ledger = useLedger(id, { glance: true });
  const billing = useGroupBilling(id);
  const cover = useCover(id);
  const channel = useReportChannel();
  const money = useMoney();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  if (!group) return <LoadState loading={loading} error={error} onRetry={() => void reload()} />;

  const m = t.home.more;
  const me = myMember(group, session?.user.id ?? null);
  const live = !group.archived_at;
  const admin = isAdminRole(me?.role) && live;
  const writer = canWrite(me?.role, isGuest) && live;
  const members = sortMembers(activeMembers(group));
  /** Quien solo mira también puede denunciar a alguien. */
  const openable = writer || Boolean(channel?.open);
  const { tabs, more } = templateOf(group.kind);
  const net = netOf(ledger.data.balances, me?.id);
  const trial = daysLeft(billing.entitlement);
  const offer =
    writer && offersPass(billing.config, billing.entitlement, { kind: group.kind, expenses: ledger.data.expenses });

  const to = (place: Place): Href => ({ pathname: `/grupos/[id]/${place}`, params: { id: group.id } });
  const part = (k: PanelKey): Row => ({
    label: k === 'review' ? m.review : partLabel(group.kind, k),
    href: { pathname: '/grupos/[id]/parte/[parte]', params: { id: group.id, parte: k } },
    on: more.includes(k) && !(isGuest && k === 'goals'),
  });
  const sections: [string, Row[]][] = [
    [
      m.close,
      [
        {
          label: m.balances,
          hint: net
            ? `${net > 0 ? t.home.cards.inFavor : t.home.cards.toPay}: ${money(Math.abs(net), group.currency)}`
            : undefined,
          href: to('saldos'),
        },
        { label: m.pay, href: to('liquidar'), on: writer },
        part('review'),
        { label: m.export, href: to('exportar') },
        { label: t.legalReport.open, href: to('informe') },
      ],
    ],
    [
      m.see,
      [
        part('children'),
        part('days'),
        part('spend'),
        // Donde hay «En qué se va», las estadísticas están dentro: no se ofrece lo mismo dos veces.
        { label: t.stats.open, href: to('estadisticas'), on: !more.includes('spend') },
        { label: m.budget, href: to('presupuesto') },
        part('goals'),
      ],
    ],
    [
      m.group,
      [
        {
          label: t.expenses.recurring.title,
          href: to('recurrentes'),
          on: !tabs.includes('receipts'),
        },
        { label: t.expenses.importCsv.title, href: to('importar'), on: writer },
        {
          label: t.premium.title,
          hint: offer ? (trial > 0 ? t.premium.offerTrial(trial) : t.premium.offer) : undefined,
          href: to('premium'),
        },
        { label: t.groups.detail.settings, href: to('ajustes'), on: Boolean(me) },
      ],
    ],
  ];

  async function add() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const memberId = await addMemberWithoutAccount(group!.id, name.trim());
      setName('');
      setAdding(false);
      await Promise.all([reload(), ledger.reload()]);
      // Su ficha explica que hay que decírselo, y trae el mensaje escrito.
      if (channel?.open)
        router.push({ pathname: '/grupos/[id]/miembro/[memberId]', params: { id: group!.id, memberId } });
    } catch (e) {
      setNotice(groupErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen wide title={m.title}>
      <Stack.Screen options={{ title: m.title }} />
      <Columns
        lead={
          <>
            <Text variant="display" accessibilityRole="header">
              {group.name}
            </Text>
            <Notice message={notice ?? error} />
            <Section label={`${m.people} · ${members.length}`}>
              <View style={styles.people}>
                {members.map((x) => (
                  <Pressable
                    key={x.id}
                    accessibilityRole={openable ? 'button' : undefined}
                    accessibilityLabel={`${x.display_name}. ${memberHint(x, me)}`}
                    disabled={!openable}
                    onPress={() =>
                      router.push({
                        pathname: '/grupos/[id]/miembro/[memberId]',
                        params: { id: group.id, memberId: x.id },
                      })
                    }
                    style={({ pressed }) => [styles.person, { opacity: pressed ? 0.6 : 1 }]}>
                    <Avatar name={x.display_name} size={52} />
                    <Text variant="caption" numberOfLines={1}>
                      {x.id === me?.id ? t.groups.you : x.display_name}
                    </Text>
                    {x.user_id ? null : (
                      <Text variant="caption" tone="muted" numberOfLines={1}>
                        {t.groups.noAccount}
                      </Text>
                    )}
                  </Pressable>
                ))}
              </View>
              {admin ? <Button label={t.groups.detail.invite} onPress={() => router.push(to('invitar'))} /> : null}
              {!writer ? null : adding ? (
                <View style={styles.add}>
                  <TextField
                    label={t.groups.detail.addWithoutAccount}
                    hint={t.groups.detail.addWithoutAccountHint}
                    placeholder={t.groups.detail.addPlaceholder}
                    value={name}
                    onChangeText={setName}
                    maxLength={60}
                    autoFocus
                    onSubmitEditing={add}
                    returnKeyType="done"
                  />
                  <Button
                    label={t.groups.detail.add}
                    variant="secondary"
                    loading={busy}
                    disabled={!name.trim()}
                    onPress={add}
                  />
                </View>
              ) : (
                <Button label={t.groups.detail.addWithoutAccount} variant="ghost" onPress={() => setAdding(true)} />
              )}
            </Section>
          </>
        }>
        {sections.map(([label, rows], i) => (
          <Section key={label} label={label}>
            {rows
              .filter((x) => x.on !== false)
              .map((x) => (
                <Fragment key={x.label}>
                  <ListRow label={x.label} hint={x.hint} onPress={() => router.push(x.href)} />
                  <Rule />
                </Fragment>
              ))}
            {i === sections.length - 1 ? (
              <>
                <ListRow
                  label={cover.uri ? m.coverChange : m.cover}
                  hint={m.coverHint}
                  onPress={() => {
                    setNotice(null);
                    cover.choose().catch(() => setNotice(m.coverFailed));
                  }}
                />
                <Rule />
                {cover.uri ? (
                  <>
                    <ListRow label={m.coverRemove} onPress={() => void cover.remove()} />
                    <Rule />
                  </>
                ) : null}
              </>
            ) : null}
          </Section>
        ))}
      </Columns>
    </Screen>
  );
}

const styles = StyleSheet.create({
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, paddingVertical: space.lg },
  person: { width: 64, alignItems: 'center', gap: space.xs },
  add: { gap: space.md, paddingVertical: space.md },
});
