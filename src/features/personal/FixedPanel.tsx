import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button, Columns, Rule, Section, Text } from '@/components/ui';
import { sumCents } from '@/domain';
import { Line } from '@/features/home/parts';
import { dayWords, whole } from '@/features/home/words';
import { percentText, t } from '@/i18n';
import { useDiscreet } from '@/lib/discreet';
import { space } from '@/theme';

import type { Money } from './parts';
import type { FixedRow } from './rules';

export function FixedPanel({
  rows,
  currency,
  today,
  money,
}: {
  rows: FixedRow[];
  currency: string;
  today: string;
  money: Money;
}) {
  const f = t.personal.fixed;
  const { hidden } = useDiscreet();
  const show = (cents: number) => money(cents, currency);
  const out = rows.filter((r) => r.kind === 'gasto');
  const own = out.filter((r) => !r.group);
  const shared = out.filter((r) => r.group);
  const income = rows.filter((r) => r.kind === 'ingreso');
  const monthly = sumCents(out.map((r) => r.monthly));
  const entra = sumCents(income.map((r) => r.monthly));

  const list = (label: string, items: FixedRow[]) =>
    items.length ? (
      <Section label={label}>
        {items.map((r) => {
          const when = `${t.personal.every[r.every]} · ${r.group?.name ?? f.next(dayWords(r.next, today).toLowerCase())}`;
          const amount = show(r.cents);
          return (
            <View key={r.key}>
              <Line
                title={r.title}
                detail={when}
                amount={amount}
                side={
                  r.every === 'mes' ? null : (
                    <Text variant="caption" tone="muted">
                      {f.perMonth(show(r.monthly))}
                    </Text>
                  )
                }
                label={[r.title, amount, when].join(', ')}
                onPress={() =>
                  router.push(
                    (r.group ? `/grupos/${r.group.id}/recurrentes` : `/finanzas/apunte?fijo=${r.fixedId}`) as never,
                  )
                }
              />
              <Rule />
            </View>
          );
        })}
      </Section>
    ) : null;

  return (
    <Columns
      lead={
        <>
          <View style={styles.words}>
            <Text variant="display" accessibilityRole="header">
              {out.length ? f.head(whole(show(monthly))) : f.none}
            </Text>
            <Text tone="muted">
              {!out.length
                ? f.noneHint
                : entra && !hidden
                  ? `${f.share(percentText(Math.round((monthly * 100) / entra)))} ${f.hint}`
                  : f.hint}
            </Text>
          </View>
          <Button label={f.add} variant="secondary" onPress={() => router.push('/finanzas/apunte?cada=mes' as never)} />
        </>
      }>
      {list(f.out, own)}
      {list(f.groups, shared)}
      {list(f.in, income)}
    </Columns>
  );
}

const styles = StyleSheet.create({ words: { gap: space.sm } });
