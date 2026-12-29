import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Button, Columns, Notice, Rule, Screen, Section, Skeleton, SkeletonList, Text } from '@/components/ui';
import type { DayMark } from '@/features/calendar/events';
import { Legend } from '@/features/calendar/Legend';
import { calendarHref } from '@/features/calendar/link';
import { MonthGrid } from '@/features/calendar/MonthGrid';
import { useLedger } from '@/features/expenses/hooks';
import { isoDate } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { activeMembers, canWrite, myMember } from '@/features/groups/rules';
import { lastDay, monthReceipts, type Receipt, shiftMonth } from '@/features/home/month';
import { Line, MonthNav } from '@/features/home/parts';
import { templateOf } from '@/features/home/template';
import { useExtras } from '@/features/home/useExtras';
import { dayWords, monthHead, monthName } from '@/features/home/words';
import { monthOf } from '@/features/planning/rules';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { space } from '@/theme';

/** Hasta dónde se mira hacia delante: más allá, un recibo fijo es una suposición. */
const AHEAD = 12;

/** Los recibos fijos del grupo en el mes: qué falta, a quién le toca y qué se ha apuntado ya. Solo lee. */
export default function ReceiptCalendar() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, isGuest } = useAuth();
  const { data: group, loading, error, reload, offlineSince } = useGroup(id);
  const ledger = useLedger(id, { glance: true });
  const extras = useExtras(group, isGuest);
  const show = useMoney();
  const { hidden } = useDiscreet();
  const today = isoDate();
  const current = monthOf(today);
  const [month, setMonth] = useState(current);
  if (!group) return <LoadState loading={loading} error={error} onRetry={() => void reload()} />;

  const c = t.home.receipts;
  const me = myMember(group, session?.user.id ?? null);
  const writer = canWrite(me?.role, isGuest) && !group.archived_at;
  const live = new Set(activeMembers(group).map((m) => m.id));
  const others = activeMembers(group).filter((m) => m.id !== me?.id && m.role !== 'observer');
  const only = others.length === 1 ? others[0].display_name : null;
  const nameOf = (memberId: string) => group.members.find((m) => m.id === memberId)?.display_name ?? '?';
  const money = (cents: number) => show(cents, group.currency);
  const waiting = extras.loading || (ledger.loading && !ledger.data.expenses.length);
  const failed = !extras.loading && !extras.data.rules;
  const { coming, done } = monthReceipts(extras.data.rules ?? [], ledger.data.expenses, live, me?.id, month);
  // El repaso solo existe donde el grupo lo lleva, y solo si aún no ha pasado.
  const review = templateOf(group.kind).tabs.includes('review') && lastDay(month) >= today ? lastDay(month) : null;
  const sum = (xs: readonly Receipt[]) => xs.reduce((a, x) => a + x.cents, 0);
  const total = sum(coming);
  const mine = sum(coming.filter((x) => x.payer === me?.id));
  const here = month === current;

  // El mismo lenguaje que el calendario de todos los grupos: arriba tu parte, abajo la de los demás.
  const marks = new Map<string, DayMark>();
  if (review) marks.set(review, { part: null, coming: true, todo: false, count: 1 });
  for (const day of new Set([...coming, ...done].map((x) => x.date))) {
    const own = [...done, ...coming].filter((x) => x.date === day);
    marks.set(day, {
      part: own.reduce((a, x) => a + x.mine, 0) / Math.max(1, sum(own)),
      coming: own.every((x) => !x.expense),
      todo: false,
      count: own.length + (day === review ? 1 : 0),
    });
  }
  const headline = coming.length
    ? here
      ? c.left(coming.length)
      : c.leftIn(coming.length, monthName(month))
    : here
      ? c.noneLeft
      : c.noneIn(monthName(month));
  const intro = coming.length
    ? mine === total
      ? c.sumMine(money(total))
      : mine === 0 && only
        ? c.sumTheirs(money(total), only)
        : mine === 0
          ? c.sum(money(total))
          : c.sumBoth(money(total), money(mine), money(total - mine), only ?? c.rest)
    : extras.data.rules?.length
      ? null
      : c.empty;

  const rows: (Receipt | 'review')[] = [...coming, ...(review ? (['review'] as const) : [])];
  const row = (r: Receipt) => {
    const who = r.payer === me?.id ? c.yourTurn : c.theirTurn(nameOf(r.payer));
    const detail = `${dayWords(r.date, today)} · ${who}`;
    const share = t.home.list.share(money(r.mine));
    return (
      <View key={r.key}>
        <Line
          title={r.name}
          detail={detail}
          amount={money(r.cents)}
          side={
            <Text variant="caption" tone="muted">
              {share}
            </Text>
          }
          label={[r.name, money(r.cents), detail, share].join(', ')}
          onPress={
            r.expense
              ? () =>
                  router.push({
                    pathname: '/grupos/[id]/gasto/[expenseId]',
                    params: { id: group.id, expenseId: r.expense!.id },
                  })
              : undefined
          }
        />
        <Rule />
      </View>
    );
  };
  const reviewWho = others.length === 1 ? t.home.cards.both : t.home.cards.all;
  const manage = () => router.push({ pathname: '/grupos/[id]/recurrentes', params: { id: group.id } });

  return (
    <Screen wide title={c.title}>
      <Stack.Screen options={{ title: c.title }} />
      <Columns
        lead={
          <>
            <OfflineNotice since={ledger.offlineSince ?? offlineSince} />
            {waiting ? (
              <Skeleton width="85%" height={74} round={12} />
            ) : failed ? (
              <View>
                <Notice message={c.error} />
                <Button label={t.common.retry} variant="ghost" onPress={() => void extras.reload()} />
              </View>
            ) : (
              <View style={styles.words}>
                <Text variant="title" accessibilityRole="header">
                  {headline}
                </Text>
                {intro ? <Text tone="muted">{intro}</Text> : null}
              </View>
            )}
            <MonthNav
              label={monthHead(month, today)}
              onPrev={() => setMonth(shiftMonth(month, -1))}
              onNext={month < shiftMonth(current, AHEAD) ? () => setMonth(shiftMonth(month, 1)) : undefined}
            />
            <MonthGrid
              month={month}
              today={today}
              marks={marks}
              hidden={hidden}
              onDay={(d) => router.push(calendarHref(d, 'mes', { groups: [group.id], kinds: [] }))}
            />
            <Legend todo={false} />
          </>
        }>
        {waiting ? <SkeletonList rows={3} /> : null}
        {!waiting && rows.length ? (
          <Section label={c.coming}>
            {coming.map(row)}
            {review ? (
              <>
                <Line
                  title={c.reviewRow}
                  detail={`${dayWords(review, today)} · ${reviewWho}`}
                  amount={c.reviewTime}
                  label={`${c.reviewRow}, ${dayWords(review, today)}, ${reviewWho}, ${c.reviewTime}`}
                  onPress={() =>
                    router.dismissTo({ pathname: '/grupos/[id]', params: { id: group.id, ver: 'review' } })
                  }
                />
                <Rule />
              </>
            ) : null}
          </Section>
        ) : null}
        {!waiting && done.length ? (
          <Section label={c.done} action={<Text variant="amount">{money(sum(done))}</Text>}>
            {done.map(row)}
          </Section>
        ) : null}
        {writer ? <Button label={c.add} variant="secondary" onPress={manage} /> : null}
      </Columns>
    </Screen>
  );
}

const styles = StyleSheet.create({ words: { gap: space.sm } });
