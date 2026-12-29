import { router, Stack } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Button, Columns, Notice, Rule, Screen, Section, Skeleton, SkeletonList, Text } from '@/components/ui';
import { expenseErrorMessage } from '@/features/expenses/api';
import { isoDate } from '@/features/expenses/rules';
import { loadSlices, moneyView } from '@/features/home/money';
import { Line } from '@/features/home/parts';
import { dayWords, whole } from '@/features/home/words';
import { monthOf } from '@/features/planning/rules';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useMoney } from '@/lib/discreet';
import { loadWithCache, peek } from '@/lib/offlineCache';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { space } from '@/theme';

type Data = Awaited<ReturnType<typeof loadSlices>>;
const KEY = 'dinero';

/** «Mi dinero»: lo que te toca este mes en todos tus grupos. Es de quien mira, y solo lo ve quien mira. */
export default function MyMoney() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const money = useMoney();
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

  const m = t.home.money;
  const today = isoDate();
  const view = data ? moneyView(data.slices, userId, monthOf(today)) : null;
  const main = view?.totals[0];
  const rest = (view?.totals ?? []).slice(1).filter((x) => x.mine);
  const title = (
    <Text variant="label" tone="muted">
      {`${m.title} · ${t.home.tabs.now}`}
    </Text>
  );

  if (!view)
    return (
      <Screen title={m.title}>
        <Stack.Screen options={{ title: m.title }} />
        {title}
        <Notice message={error} />
        {error ? (
          <Button label={t.common.retry} variant="secondary" onPress={() => void load()} />
        ) : (
          <>
            <Skeleton width="85%" height={74} round={12} />
            <SkeletonList rows={3} />
          </>
        )}
      </Screen>
    );
  if (!main)
    return (
      <Screen title={m.title}>
        <Stack.Screen options={{ title: m.title }} />
        {title}
        <EmptyState
          title={m.emptyTitle}
          body={m.emptyBody}
          action={{ label: t.groups.create, onPress: () => router.push('/grupos/nuevo') }}
        />
      </Screen>
    );

  return (
    <Screen wide title={m.title}>
      <Stack.Screen options={{ title: m.title }} />
      <Columns
        lead={
          <>
            <OfflineNotice since={since} />
            <Notice message={error} />
            <View style={styles.words}>
              {title}
              <Text variant="display" accessibilityRole="header">
                {main.mine ? m.head(whole(money(main.mine, main.currency))) : m.headNone}
              </Text>
              <Text tone="muted">{`${m.paid(money(main.paid, main.currency))} ${m.private}`}</Text>
              {rest.length ? (
                <Text tone="muted">{m.others(rest.map((x) => money(x.mine, x.currency)).join(', '))}</Text>
              ) : null}
            </View>
            {data!.missing ? <Notice tone="info" message={m.partial} /> : null}
          </>
        }>
        <Section label={m.groups}>
          {view.rows.map((g) => {
            const share = m.share(money(g.mine, g.currency));
            const net = g.net ? money(Math.abs(g.net), g.currency) : m.square;
            const what = g.net > 0 ? m.inFavor : g.net < 0 ? m.toPay : '';
            return (
              <View key={g.id}>
                <Line
                  title={g.name}
                  detail={share}
                  amount={net}
                  side={
                    what ? (
                      <Text variant="caption" tone="muted">
                        {what}
                      </Text>
                    ) : null
                  }
                  label={[g.name, share, `${net} ${what}`.trim()].join(', ')}
                  onPress={() => router.push({ pathname: '/grupos/[id]', params: { id: g.id } })}
                />
                <Rule />
              </View>
            );
          })}
        </Section>
        <Section label={m.coming}>
          {view.coming.length ? (
            view.coming.map((r) => {
              const detail = `${dayWords(r.date, today)} · ${r.group}`;
              const amount = money(r.cents, r.currency);
              return (
                <View key={r.key}>
                  <Line
                    title={r.name}
                    detail={detail}
                    amount={amount}
                    label={[r.name, amount, detail].join(', ')}
                    onPress={() => router.push({ pathname: '/grupos/[id]/calendario', params: { id: r.groupId } })}
                  />
                  <Rule />
                </View>
              );
            })
          ) : (
            <Text tone="muted" style={styles.none}>
              {m.comingNone}
            </Text>
          )}
        </Section>
      </Columns>
    </Screen>
  );
}

const styles = StyleSheet.create({
  words: { gap: space.sm },
  none: { paddingVertical: space.lg },
});
