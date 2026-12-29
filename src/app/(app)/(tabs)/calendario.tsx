import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Button, Columns, Notice, Rule, Screen, Section, Skeleton, SkeletonList, Text } from '@/components/ui';
import { Month } from '@/features/calendar/Month';
import { dayMarks, type Entry, monthEntries } from '@/features/calendar/view';
import { expenseErrorMessage } from '@/features/expenses/api';
import { isoDate } from '@/features/expenses/rules';
import { loadSlices } from '@/features/home/money';
import { shiftMonth } from '@/features/home/month';
import { Line } from '@/features/home/parts';
import { dayWords, monthHead, monthName } from '@/features/home/words';
import { monthOf } from '@/features/planning/rules';
import { t } from '@/i18n';
import { useMoney } from '@/lib/discreet';
import { useAuth } from '@/lib/auth';
import { loadWithCache, peek } from '@/lib/offlineCache';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { space } from '@/theme';

type Data = Awaited<ReturnType<typeof loadSlices>>;
/** La misma copia que «Mi dinero»: son los mismos datos. */
const KEY = 'dinero';
const AHEAD = 12;

/** Pestaña «Calendario»: los recibos de todos tus grupos, en su día. Solo lee. */
export default function CalendarTab() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const money = useMoney();
  const today = isoDate();
  const current = monthOf(today);
  const [month, setMonth] = useState(current);
  const [data, setData] = useState<Data | null>(() => peek<Data>(KEY));
  const [since, setSince] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);

  const load = useCallback(async () => {
    const mine = ++turn.current;
    const show = (d: Data, offline: string | null) => {
      if (mine !== turn.current) return;
      setData(d);
      setSince(offline);
    };
    try {
      setError(null);
      const r = await loadWithCache(KEY, loadSlices, (d) => show(d, null));
      show(r.data, r.offlineSince);
    } catch (e) {
      if (mine === turn.current) setError(expenseErrorMessage(e));
    }
  }, []);
  useFocusLoad(load);

  const c = t.calendar;
  const r = t.home.receipts;
  if (!data)
    return (
      <Screen>
        <Text variant="display" accessibilityRole="header">
          {c.title}
        </Text>
        <Notice message={error} />
        {error ? (
          <Button label={t.common.retry} variant="secondary" onPress={() => void load()} />
        ) : (
          <>
            <Skeleton width="100%" height={320} round={24} />
            <SkeletonList rows={3} />
          </>
        )}
      </Screen>
    );
  if (!data.slices.length)
    return (
      <Screen>
        <Text variant="display" accessibilityRole="header">
          {c.title}
        </Text>
        <EmptyState
          title={c.emptyTitle}
          body={c.emptyBody}
          action={{ label: t.groups.create, onPress: () => router.push('/grupos/nuevo') }}
        />
      </Screen>
    );

  const { coming, done } = monthEntries(data.slices, userId, month);
  const here = month === current;
  const headline = coming.length
    ? here
      ? r.left(coming.length)
      : r.leftIn(coming.length, monthName(month))
    : here
      ? r.noneLeft
      : r.noneIn(monthName(month));
  const row = (e: Entry) => {
    const detail = [dayWords(e.date, today), e.group, e.yours ? c.youPay : c.pays(e.payerName)].join(' · ');
    const amount = money(e.cents, e.currency);
    const share = t.home.list.share(money(e.mine, e.currency));
    return (
      <View key={`${e.groupId}:${e.key}`}>
        <Line
          title={e.name}
          detail={detail}
          amount={amount}
          side={
            <Text variant="caption" tone="muted">
              {share}
            </Text>
          }
          label={[e.name, amount, detail, share].join(', ')}
          onPress={() =>
            e.expense
              ? router.push({
                  pathname: '/grupos/[id]/gasto/[expenseId]',
                  params: { id: e.groupId, expenseId: e.expense.id },
                })
              : router.push({ pathname: '/grupos/[id]/calendario', params: { id: e.groupId } })
          }
        />
        <Rule />
      </View>
    );
  };

  return (
    <Screen wide>
      <Columns
        lead={
          <>
            <OfflineNotice since={since} />
            <Notice message={error} />
            <View style={styles.words}>
              <Text variant="label" tone="muted">
                {c.title}
              </Text>
              <Text variant="display" accessibilityRole="header">
                {headline}
              </Text>
            </View>
            {data.missing ? <Notice tone="info" message={t.home.money.partial} /> : null}
            <Month
              month={month}
              today={today}
              marks={dayMarks([...done, ...coming])}
              label={monthHead(month, today)}
              onPrev={() => setMonth(shiftMonth(month, -1))}
              onNext={month < shiftMonth(current, AHEAD) ? () => setMonth(shiftMonth(month, 1)) : undefined}
              legend={[
                ['mine', r.mine],
                ['theirs', c.others],
              ]}
            />
          </>
        }>
        {coming.length ? <Section label={r.coming}>{coming.map(row)}</Section> : null}
        {done.length ? <Section label={r.done}>{done.map(row)}</Section> : null}
        {coming.length || done.length ? null : <Text tone="muted">{c.none}</Text>}
      </Columns>
    </Screen>
  );
}

const styles = StyleSheet.create({ words: { gap: space.sm } });
