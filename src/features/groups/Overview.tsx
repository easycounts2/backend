import { router } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Skeleton, Text, useWide } from '@/components/ui';
import { isoDate } from '@/features/expenses/rules';
import { AnimatedFigure } from '@/features/home/parts';
import { type Signal, Signals } from '@/features/home/Signals';
import { dayWords } from '@/features/home/words';
import { netTotals } from '@/features/ledger/standing';
import type { GroupState } from '@/features/ledger/useGroupStates';
import { t } from '@/i18n';
import { useMoney } from '@/lib/discreet';
import { space } from '@/theme';

import type { Group } from './types';

/** Lo tuyo entre todos los grupos: el saldo en una frase, lo que espera tu sí y el próximo recibo. */
export function Overview({
  groups,
  states,
  ready,
}: {
  groups: readonly Group[];
  states: Record<string, GroupState>;
  ready: boolean;
}) {
  const show = useMoney();
  const wide = useWide();
  const screen = useWindowDimensions().width;
  const room = wide ? 440 : Math.min(screen, 560) - 2 * space.xl;
  const known = groups.filter((g) => states[g.id]);
  const o = t.groups.overview;
  if (!known.length)
    return ready ? <Text tone="muted">{o.missing(groups.length)}</Text> : <Skeleton height={112} round={20} />;

  const [first, ...rest] = netTotals(known.map((g) => ({ currency: g.currency, net: states[g.id].net })));
  const missing = ready ? groups.length - known.length : 0;
  const both = first && first.inFavor > 0 && first.toPay > 0;
  const say = first
    ? first.net > 0
      ? o.toMe
      : first.net < 0
        ? o.fromMe
        : o.soFar
    : missing || known.some((g) => !states[g.id].square && states[g.id].step.kind !== 'empty')
      ? o.soFar
      : o.even;
  const extra = rest.flatMap((x) => [
    ...(x.inFavor ? [o.inFavor(show(x.inFavor, x.currency))] : []),
    ...(x.toPay ? [o.toPay(show(x.toPay, x.currency))] : []),
  ]);
  const started = known.some((g) => states[g.id].step.kind !== 'empty');

  const waiting = known.filter((g) => states[g.id].waiting);
  const n = waiting.reduce((a, g) => a + states[g.id].waiting, 0);
  const next = known
    .flatMap((g) => (states[g.id].receipt ? [{ g, r: states[g.id].receipt! }] : []))
    .sort((a, b) => a.r.date.localeCompare(b.r.date))[0];
  const rows: Signal[] = [
    ...(n
      ? [
          {
            label: o.decide,
            title: t.home.cards.expenses(n),
            detail: o.decideIn(waiting.length, waiting.length === 1 ? waiting[0].name : null),
            icon: 'aprobar' as const,
            hot: true,
            onPress: () =>
              waiting.length === 1
                ? router.push({ pathname: '/grupos/[id]/revisar', params: { id: waiting[0].id } })
                : router.push('/actividad'),
          },
        ]
      : []),
    ...(next
      ? [
          {
            label: o.receipt,
            title: next.r.name,
            detail: `${dayWords(next.r.date, isoDate())} · ${next.g.name}`,
            icon: 'recurrente' as const,
            onPress: () => router.push({ pathname: '/grupos/[id]', params: { id: next.g.id, ver: 'receipts' } }),
          },
        ]
      : []),
  ];
  return (
    <>
      {started ? (
        <View style={styles.words}>
          <View
            accessible
            accessibilityRole="header"
            accessibilityLabel={[say, first?.net ? show(Math.abs(first.net), first.currency) : null]
              .filter(Boolean)
              .join(' ')}>
            <Text variant={first?.net ? 'heading' : 'title'}>{say}</Text>
            {first?.net ? <AnimatedFigure cents={Math.abs(first.net)} currency={first.currency} room={room} /> : null}
          </View>
          {both ? (
            <Text tone="muted">{o.both(show(first.inFavor, first.currency), show(first.toPay, first.currency))}</Text>
          ) : null}
          {extra.length ? <Text tone="muted">{o.more(extra.join(', '))}</Text> : null}
          {missing ? <Text tone="muted">{o.missing(missing)}</Text> : null}
        </View>
      ) : null}
      <Signals rows={rows} />
    </>
  );
}

const styles = StyleSheet.create({ words: { gap: space.xs } });
