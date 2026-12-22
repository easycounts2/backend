import { StyleSheet, View } from 'react-native';

import { chordHeight, CircleFace, FACE_MIN, LivingCircle, shareFraction } from '@/components/brand';
import { Odometer, Text } from '@/components/ui';
import type { CurrencyCode } from '@/domain';
import type { ExpenseStatus } from '@/features/expenses/types';
import { t } from '@/i18n';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { space } from '@/theme';

interface Props {
  size: number;
  /** Tu parte y el total, en céntimos. La línea del corte sale de aquí, con el área exacta. */
  mine: number;
  total: number;
  /** Cuántas personas más ponen algo. */
  others: number;
  currency: CurrencyCode;
  status: ExpenseStatus;
  flight?: { id: string; back?: string };
}

/**
 * Un gasto es un círculo cortado por tu parte. Abierto mientras alguien tiene que decidir,
 * cerrado cuando cuenta en el saldo, sin color si se rechaza.
 */
export function ExpenseCircle({ size, mine, total, others, currency, status, flight }: Props) {
  const { hidden } = useDiscreet();
  const money = useMoney();
  const c = t.circle;
  const rest = total - mine;
  // Con los importes ocultos la proporción también es privada: se dibuja el logo, no el reparto.
  const blank = total === 0;
  // Sin nadie más en el grupo no hay «los otros», tampoco antes de escribir el importe.
  const alone = blank && others === 0;
  const shared = (blank && !alone) || (mine > 0 && rest > 0);
  const fraction = shared && !hidden ? shareFraction(mine, total) : 0.5;
  const cut = chordHeight(size, fraction);
  const topFits = cut >= FACE_MIN;
  const lowFits = size - cut >= FACE_MIN;
  const label = c.part;
  const restLabel = c.rest(others);

  return (
    <View style={styles.wrap}>
      {shared && !topFits ? (
        <View style={styles.out}>
          <Text variant="label">{label}</Text>
          <Odometer cents={mine} currency={currency} figure size={56} />
        </View>
      ) : null}
      <LivingCircle
        size={size}
        fraction={fraction}
        open={status === 'accepted' ? 0 : status === 'pending' ? 0.6 : 1}
        shift={status === 'disputed' ? 1 : 0}
        off={status === 'rejected'}
        closes="sello"
        flight={flight}
        top={{
          label: mine > 0 || alone ? `${label}: ${money(mine, currency)}` : `${c.total}: ${money(total, currency)}`,
          children:
            shared && !topFits ? null : (
              <CircleFace
                size={size}
                height={cut}
                side="top"
                label={mine > 0 || blank ? label : c.total}
                cents={mine > 0 ? mine : total}
                currency={currency}
              />
            ),
        }}
        bottom={{
          label: shared ? `${restLabel}: ${money(rest, currency)}` : mine > 0 || alone ? c.onlyYou : c.notYours,
          children: !lowFits ? null : shared ? (
            <CircleFace
              size={size}
              height={size - cut}
              side="bottom"
              label={restLabel}
              cents={rest}
              currency={currency}
            />
          ) : (
            <CircleFace
              size={size}
              height={size - cut}
              side="bottom"
              label={c.part}
              word={mine > 0 || alone ? c.onlyYou : c.notYours}
            />
          ),
        }}
      />
      {shared && !lowFits ? (
        <View style={styles.out}>
          <Text variant="label" tone="muted">
            {restLabel}
          </Text>
          <Text variant="heading">{money(rest, currency)}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.lg },
  out: { alignItems: 'center', gap: space.xs },
});
