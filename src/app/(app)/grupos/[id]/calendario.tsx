import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Button, Columns, Notice, Rule, Screen, Section, Skeleton, SkeletonList, Text } from '@/components/ui';
import { useLedger } from '@/features/expenses/hooks';
import { isoDate } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { activeMembers, canWrite, myMember } from '@/features/groups/rules';
import { lastDay, monthGrid, monthReceipts, type Receipt, shiftMonth } from '@/features/home/month';
import { Line, MonthNav } from '@/features/home/parts';
import { templateOf } from '@/features/home/template';
import { useExtras } from '@/features/home/useExtras';
import { dayWords, monthHead, monthName } from '@/features/home/words';
import { monthOf } from '@/features/planning/rules';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useMoney } from '@/lib/discreet';
import { fonts, radius, space, useTheme } from '@/theme';

/** Hasta dónde se mira hacia delante: más allá, un recibo fijo es una suposición. */
const AHEAD = 12;
type Mark = 'mine' | 'theirs' | 'both' | 'review';

/** Los recibos fijos del grupo en el mes: qué falta, a quién le toca y qué se ha apuntado ya. Solo lee. */
export default function ReceiptCalendar() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, isGuest } = useAuth();
  const { data: group, loading, error, reload, offlineSince } = useGroup(id);
  const ledger = useLedger(id, { glance: true });
  const extras = useExtras(group, isGuest);
  const show = useMoney();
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

  const marks = new Map<string, Mark>();
  if (review) marks.set(review, 'review');
  for (const r of [...coming, ...done]) {
    const kind = r.payer === me?.id ? 'mine' : 'theirs';
    const before = marks.get(r.date);
    marks.set(r.date, !before || before === 'review' || before === kind ? kind : 'both');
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
            <Month
              month={month}
              today={today}
              marks={marks}
              label={monthHead(month, today)}
              onPrev={() => setMonth(shiftMonth(month, -1))}
              onNext={month < shiftMonth(current, AHEAD) ? () => setMonth(shiftMonth(month, 1)) : undefined}
              legend={[
                ['mine', c.mine],
                ...(others.length ? [['theirs', only ? c.theirs(only) : c.theirsMany] as [Mark, string]] : []),
                ...(review ? [['review', c.review] as [Mark, string]] : []),
              ]}
            />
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

function Month({
  month,
  today,
  marks,
  label,
  onPrev,
  onNext,
  legend,
}: {
  month: string;
  today: string;
  marks: ReadonlyMap<string, Mark>;
  label: string;
  onPrev: () => void;
  onNext?: () => void;
  legend: readonly (readonly [Mark, string])[];
}) {
  const { colors } = useTheme();
  const look = (m: Mark | undefined) =>
    m === 'mine'
      ? { backgroundColor: colors.bar, borderColor: colors.bar }
      : m === 'theirs'
        ? { backgroundColor: colors.barSoft, borderColor: colors.barSoft }
        : m === 'both'
          ? { backgroundColor: colors.bar, borderColor: colors.barSoft }
          : { borderColor: m ? colors.ring : 'transparent' };
  const ink = (m: Mark | undefined) =>
    m === 'mine' || m === 'both' ? colors.onBar : m === 'theirs' ? colors.onBarSoft : colors.text;
  return (
    <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <MonthNav label={label} onPrev={onPrev} onNext={onNext} />
      {/* La lista de al lado dice lo mismo con palabras: el lector de pantalla no recorre 31 casillas. */}
      <View aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <View style={styles.week}>
          {t.home.weekdayLetters.map((d, i) => (
            <View key={i} style={styles.cell}>
              <Text variant="caption" tone="muted" maxFontSizeMultiplier={1.2}>
                {d}
              </Text>
            </View>
          ))}
        </View>
        {monthGrid(month).map((week, i) => (
          <View key={i} style={styles.week}>
            {week.map((day, j) => {
              const m = day ? marks.get(day) : undefined;
              return (
                <View key={j} style={styles.cell}>
                  {day ? (
                    <View style={[styles.day, look(m)]}>
                      <Text
                        maxFontSizeMultiplier={1.2}
                        style={[
                          styles.number,
                          { color: ink(m), fontFamily: m || day === today ? fonts.semibold : fonts.regular },
                          day === today ? styles.today : null,
                        ]}>
                        {Number(day.slice(8))}
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        {legend.map(([m, text]) => (
          <View key={m} style={styles.key}>
            <View style={[styles.dot, look(m)]} />
            <Text variant="caption" tone="muted">
              {text}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  words: { gap: space.sm },
  box: { borderWidth: 1, borderRadius: radius.panel, padding: space.lg, gap: space.md },
  week: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 3 },
  day: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: 14, lineHeight: 18, fontVariant: ['tabular-nums'] },
  today: { textDecorationLine: 'underline' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: space.sm, paddingTop: space.xs },
  key: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
});
