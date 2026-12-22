import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { chordAt, LivingCircle } from '@/components/brand';
import { Odometer, Text } from '@/components/ui';
import { type CurrencyCode, formatCents } from '@/domain';
import { useDiscreet, useMoney, VEILED } from '@/lib/discreet';
import { t } from '@/i18n';
import { brand, space, useTheme } from '@/theme';

import type { NextStep } from './nextStep';

interface Props {
  groupId: string;
  size: number;
  net: number;
  currency: CurrencyCode;
  step: NextStep;
  /** De `groupCircleState`: cuánto hay pendiente y cuánto falta por liquidar. */
  apart: number;
  shift: number;
  name: (memberId: string) => string;
}

/** El grupo entero en un círculo: arriba tu saldo, abajo lo único que toca hacer. */
export function GroupCircle({ groupId: id, size, net, currency, step, apart, shift, name }: Props) {
  const { scheme } = useTheme();
  const { hidden } = useDiscreet();
  const money = useMoney();
  const c = t.circle;
  const ink = scheme === 'dark' ? brand.tinta : brand.tiza;
  const soft = scheme === 'dark' ? brand.pino : brand.menta;
  const square = step.kind === 'square';
  const settled = square || step.kind === 'empty';

  const amount = hidden ? VEILED : formatCents(Math.abs(net), currency);
  // La cifra ocupa el ancho del círculo a su altura: ni un punto menos, ni se sale.
  const figure = Math.min(size * 0.235, (chordAt(size, size * 0.3) - space.md) / (amount.length * 0.545));
  const caption = net > 0 ? t.design.inFavor : net < 0 ? t.design.toPay : t.design.even;

  const go =
    step.kind === 'decide' || step.kind === 'waiting'
      ? () => router.push({ pathname: '/grupos/[id]/gasto/[expenseId]', params: { id, expenseId: step.expense.id } })
      : step.kind === 'settle'
        ? () => router.push({ pathname: '/grupos/[id]/liquidar', params: { id, from: step.from, to: step.to } })
        : step.kind === 'others'
          ? () => router.push({ pathname: '/grupos/[id]/saldos', params: { id } })
          : step.kind === 'empty'
            ? () => router.push({ pathname: '/grupos/[id]/gasto/nuevo', params: { id } })
            : undefined;
  const mine = step.kind === 'decide' || step.kind === 'settle';

  const low =
    step.kind === 'decide'
      ? {
          label: step.more ? c.decideMore(step.more + 1) : c.decide,
          title: step.expense.description,
          line: money(step.expense.amount_cents, currency),
        }
      : step.kind === 'settle'
        ? {
            label: step.iPay ? c.iPay : c.paysMe,
            title: name(step.iPay ? step.to : step.from),
            line: money(step.cents, currency),
          }
        : step.kind === 'waiting'
          ? {
              label: c.waiting,
              title: step.expense.description,
              line: money(step.expense.amount_cents, currency),
            }
          : step.kind === 'others'
            ? { label: c.others, title: c.othersTitle, line: null }
            : step.kind === 'empty'
              ? { label: c.emptyLabel, title: c.emptyTitle, line: null }
              : { label: c.squareLabel, title: c.squareTitle, line: null };

  return (
    <LivingCircle
      size={size}
      open={settled ? 0 : Math.max(0.55, apart, shift)}
      shift={settled ? 0 : shift}
      veiled={hidden}
      onJoin={mine ? go : undefined}
      top={{
        label: hidden ? t.design.hiddenAmount : square ? t.design.square : `${caption}: ${amount}`,
        onPress: () => router.push({ pathname: '/grupos/[id]/saldos', params: { id } }),
        children: (
          <View style={[styles.top, { paddingBottom: size * 0.07 }]}>
            <Text variant="label" style={{ color: soft }}>
              {hidden ? t.design.veiled : square ? c.allOfYou : caption}
            </Text>
            {square && !hidden ? (
              <Text style={[styles.word, { color: ink, fontSize: size * 0.215, lineHeight: size * 0.25 }]}>
                {t.design.square}
              </Text>
            ) : (
              <Odometer cents={Math.abs(net)} currency={currency} color={ink} figure size={figure} />
            )}
          </View>
        ),
      }}
      bottom={{
        label: [low.label, low.title, low.line].filter(Boolean).join('. '),
        onPress: go,
        children: (
          <View style={[styles.bottom, { paddingTop: size * 0.075, maxWidth: chordAt(size, size * 0.26) }]}>
            <Text variant="label" style={styles.tinta} numberOfLines={1}>
              {low.label}
            </Text>
            <Text variant="title" style={[styles.tinta, styles.center]} numberOfLines={1} adjustsFontSizeToFit>
              {low.title}
            </Text>
            {low.line ? (
              <Text variant="bodyStrong" style={[styles.tinta, styles.tabular]}>
                {low.line}
              </Text>
            ) : null}
          </View>
        ),
      }}
    />
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'center', gap: space.xs },
  bottom: { alignItems: 'center', gap: space.xs },
  word: { fontFamily: 'Onest_600SemiBold', letterSpacing: -3 },
  tinta: { color: brand.tinta },
  center: { textAlign: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
});
