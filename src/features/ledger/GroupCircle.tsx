import { router } from 'expo-router';

import { CircleFace, LivingCircle } from '@/components/brand';
import { type CurrencyCode, formatCents } from '@/domain';
import { useDiscreet, useMoney, VEILED } from '@/lib/discreet';
import { t } from '@/i18n';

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
  /** Quien solo mira ve el estado, pero no se le propone hacer nada. */
  writer?: boolean;
}

/** El grupo entero en un círculo: arriba tu saldo, abajo lo único que toca hacer. */
export function GroupCircle({ groupId: id, size, net, currency, step, apart, shift, name, writer = true }: Props) {
  const { hidden, toggle } = useDiscreet();
  const money = useMoney();
  const c = t.circle;
  const square = step.kind === 'square';
  const settled = square || step.kind === 'empty';

  const amount = hidden ? VEILED : formatCents(Math.abs(net), currency);
  const caption = net > 0 ? t.design.inFavor : net < 0 ? t.design.toPay : t.design.even;

  const act =
    step.kind === 'decide' || step.kind === 'waiting'
      ? () => router.push({ pathname: '/grupos/[id]/gasto/[expenseId]', params: { id, expenseId: step.expense.id } })
      : step.kind === 'settle'
        ? () => router.push({ pathname: '/grupos/[id]/liquidar', params: { id, from: step.from, to: step.to } })
        : step.kind === 'others'
          ? () => router.push({ pathname: '/grupos/[id]/saldos', params: { id } })
          : step.kind === 'empty'
            ? () => router.push({ pathname: '/grupos/[id]/gasto/nuevo', params: { id } })
            : undefined;
  const go = writer || step.kind === 'decide' || step.kind === 'waiting' ? act : undefined;
  // Decidir puede quien tiene un gasto que le toca, también sin cuenta; pagar, solo quien escribe.
  const mine = step.kind === 'decide' || (writer && step.kind === 'settle');
  const hint = !mine || hidden ? null : step.kind === 'decide' ? c.joinDecide : c.joinSettle;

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
              ? { label: writer ? c.emptyLabel : c.quietLabel, title: writer ? c.emptyTitle : c.quietTitle, line: null }
              : { label: c.squareLabel, title: c.squareTitle, line: null };

  return (
    <LivingCircle
      size={size}
      open={settled ? 0 : Math.max(0.55, apart, shift)}
      shift={settled ? 0 : shift}
      veiled={hidden}
      onJoin={mine ? go : undefined}
      flight={{ id: `group:${id}`, back: `row:${id}` }}
      unveil={{ label: t.design.discreetOn, onPress: toggle }}
      top={{
        label: hidden ? t.design.hiddenAmount : square ? t.design.square : `${caption}: ${amount}`,
        onPress: () => router.push({ pathname: '/grupos/[id]/saldos', params: { id } }),
        children: (
          <CircleFace
            size={size}
            height={size / 2}
            side="top"
            label={hidden ? t.design.veiled : square ? c.allOfYou : caption}
            word={square && !hidden ? t.design.square : undefined}
            cents={Math.abs(net)}
            currency={currency}
          />
        ),
      }}
      bottom={{
        label: [low.label, low.title, low.line].filter(Boolean).join('. '),
        onPress: go,
        to:
          step.kind === 'decide' || step.kind === 'waiting'
            ? `expense:${step.expense.id}`
            : step.kind === 'settle'
              ? `pay:${id}`
              : undefined,
        children: (
          <CircleFace
            size={size}
            height={size / 2}
            side="bottom"
            label={low.label}
            word={low.title}
            line={low.line}
            hint={hint}
          />
        ),
      }}
    />
  );
}
