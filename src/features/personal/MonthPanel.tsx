import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { BarFace, LivingMark, useMarkSize } from '@/components/brand';
import { Button, Columns, Section, Text } from '@/components/ui';
import type { CurrencyCode } from '@/domain';
import { Line, MonthNav } from '@/features/home/parts';
import { shiftMonth } from '@/features/home/month';
import { dayWords, monthHead, monthName, whole } from '@/features/home/words';
import { monthOf } from '@/features/planning/rules';
import { t } from '@/i18n';
import { useDiscreet } from '@/lib/discreet';
import { space, useTheme } from '@/theme';

import { Figure, ItemLine, type Money } from './parts';
import { leadOf, type MonthView, perDay } from './rules';

/** Lo que te queda, dicho en una frase. Sin ingresos apuntados no se inventa: se dice lo que va saliendo. */
export function headline(v: MonthView, month: string, today: string, money: Money): string {
  const h = t.personal.head;
  const now = monthOf(today);
  const show = (cents: number) => whole(money(cents, v.currency));
  const name = monthName(month);
  const { out } = v.sums;
  const { kind, cents } = leadOf(v.sums);
  if (v.empty) return month === now ? h.none : h.nonePast(name);
  if (!v.sums.in) return month === now ? h.out(show(out)) : (month < now ? h.outPast : h.outNext)(name, show(out));
  if (kind === 'even') return h.even;
  if (kind === 'aside') return h.aside(show(cents));
  if (kind === 'over') return month < now ? h.overPast(name, show(cents)) : h.over(show(cents));
  return month === now ? h.left(show(cents)) : (month < now ? h.leftPast : h.leftNext)(name, show(cents));
}

export function MonthPanel({
  view: v,
  month,
  today,
  money,
  onMonth,
}: {
  view: MonthView;
  month: string;
  today: string;
  money: Money;
  onMonth: (month: string) => void;
}) {
  const p = t.personal;
  const { colors } = useTheme();
  const { hidden } = useDiscreet();
  const size = Math.min(useMarkSize(420), 280);
  const { sums } = v;
  const show = (cents: number) => money(cents, v.currency);
  const daily = sums.in ? perDay(sums.left, month, today) : null;
  const both = sums.in + sums.out;
  const kept = whole(show(Math.abs(sums.aside)));
  // La primera frase acompaña a la cifra; las demás van bajo el símbolo, para que se vea sin bajar.
  const [first, ...more] = [
    daily !== null ? p.perDay(whole(show(daily - (daily % 100))), dayOfEnd(month)) : null,
    sums.in && v.expected && month >= monthOf(today) ? p.expected(whole(show(v.expected))) : null,
    sums.in && sums.aside ? (sums.aside < 0 ? p.usedAside : sums.left < 0 ? p.alsoAside : p.lessAside)(kept) : null,
    !sums.in ? p.noIncome : null,
    sums.waiting ? p.waiting(whole(show(sums.waiting))) : null,
  ].filter((x): x is string => Boolean(x));

  return (
    <Columns
      lead={
        <>
          <MonthNav
            label={monthHead(month, today)}
            onPrev={() => onMonth(shiftMonth(month, -1))}
            onNext={month < shiftMonth(monthOf(today), 12) ? () => onMonth(shiftMonth(month, 1)) : undefined}
          />
          <View style={styles.words}>
            <Text variant="display" accessibilityRole="header" accessibilityLiveRegion="polite">
              {headline(v, month, today, money)}
            </Text>
            {first ? <Text tone="muted">{first}</Text> : null}
          </View>
          {both ? (
            <View style={styles.mark}>
              <LivingMark
                size={size}
                // En modo discreto el largo de la barra tampoco cuenta nada.
                fraction={hidden ? 0.5 : sums.in / both}
                open={0}
                veiled={hidden}
                top={{
                  label: `${p.in}, ${show(sums.in)}`,
                  children: <BarFace label={p.in} cents={sums.in} currency={v.currency as CurrencyCode} />,
                }}
                bottom={{
                  label: `${p.out}, ${show(sums.out)}`,
                  children: <BarFace label={p.out} cents={sums.out} currency={v.currency as CurrencyCode} />,
                }}
              />
            </View>
          ) : null}
          {more.length ? (
            <View style={styles.words}>
              {more.map((n) => (
                <Text key={n} tone="muted">
                  {n}
                </Text>
              ))}
            </View>
          ) : null}
          {!sums.in && month >= monthOf(today) ? (
            <Button
              label={p.addIncome}
              variant="secondary"
              onPress={() => router.push('/finanzas/apunte?tipo=ingreso&cada=mes' as never)}
            />
          ) : null}
        </>
      }>
      {v.empty ? null : (
        <Section label={p.rows.title}>
          <Figure title={p.rows.in} amount={show(sums.in)} count={v.income.length} color={colors.ring}>
            {v.income.map((i) => (
              <ItemLine key={i.key} item={i} day={dayWords(i.date, today)} money={money} />
            ))}
          </Figure>
          <Figure
            title={p.rows.spent}
            amount={show(sums.spent)}
            count={v.done.length + v.groups.filter((g) => g.spent).length}
            color={colors.bar}>
            {v.groups
              .filter((g) => g.spent)
              .map((g) => (
                <GroupLine key={g.id} id={g.id} name={g.name} amount={show(g.spent)} to="gastos" />
              ))}
            {[...v.done].reverse().map((i) => (
              <ItemLine key={i.key} item={i} day={dayWords(i.date, today)} money={money} />
            ))}
          </Figure>
          <Figure
            title={p.rows.coming}
            amount={show(sums.coming)}
            count={v.coming.length + v.groups.filter((g) => g.coming).length}
            color={colors.barSoft}>
            {v.groups
              .filter((g) => g.coming)
              .map((g) => (
                <GroupLine key={g.id} id={g.id} name={g.name} amount={show(g.coming)} to="calendario" />
              ))}
            {v.coming.map((i) => (
              <ItemLine key={i.key} item={i} day={dayWords(i.date, today)} money={money} />
            ))}
          </Figure>
          <Figure title={p.rows.aside} amount={show(sums.aside)} count={v.aside.length}>
            {v.aside.map(({ goal, cents }) => {
              const what = cents > 0 ? p.rows.toGoal : p.rows.fromGoal;
              const amount = show(Math.abs(cents));
              return (
                <Line
                  key={goal.id}
                  title={goal.name}
                  detail={what}
                  amount={amount}
                  label={[goal.name, what, amount].join(', ')}
                />
              );
            })}
          </Figure>
        </Section>
      )}
    </Columns>
  );
}

const dayOfEnd = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return String(new Date(Date.UTC(y, m, 0)).getUTCDate());
};

function GroupLine({
  id,
  name,
  amount,
  to,
}: {
  id: string;
  name: string;
  amount: string;
  to: 'gastos' | 'calendario';
}) {
  const detail = t.personal.rows.group;
  return (
    <Line
      title={name}
      detail={detail}
      amount={amount}
      label={[name, detail, amount].join(', ')}
      onPress={() => router.push(`/grupos/${id}/${to}` as never)}
    />
  );
}

const styles = StyleSheet.create({
  words: { gap: space.sm },
  mark: { alignItems: 'center' },
});
