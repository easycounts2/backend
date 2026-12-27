import { BarFace, LivingMark, shareFraction } from '@/components/brand';
import type { CurrencyCode } from '@/domain';
import type { ExpenseStatus } from '@/features/expenses/types';
import { t } from '@/i18n';
import { useDiscreet, useMoney } from '@/lib/discreet';

interface Props {
  size: number;
  /** Tu parte y el total, en céntimos. El largo de cada barra sale de aquí, con su proporción exacta. */
  mine: number;
  total: number;
  /** Cuántas personas más ponen algo. */
  others: number;
  currency: CurrencyCode;
  status: ExpenseStatus;
  flight?: { id: string; back?: string };
}

/**
 * Un gasto son dos barras: tu parte y la del resto. Fuera de línea mientras alguien tiene que
 * decidir, a ras cuando cuenta en el saldo, sin color si se rechaza.
 */
export function ExpenseMark({ size, mine, total, others, currency, status, flight }: Props) {
  const { hidden } = useDiscreet();
  const money = useMoney();
  const c = t.circle;
  const rest = total - mine;
  const blank = total === 0;
  // Sin nadie más en el grupo no hay «los otros», tampoco antes de escribir el importe.
  const alone = blank && others === 0;
  const shared = (blank && !alone) || (mine > 0 && rest > 0);
  const restLabel = c.rest(others);
  const only = mine > 0 || alone ? c.onlyYou : c.notYours;

  return (
    <LivingMark
      size={size}
      // Con los importes ocultos la proporción también es privada: se dibuja el logo, no el reparto.
      fraction={shared && !hidden ? shareFraction(mine, total) : 0.5}
      open={status === 'accepted' ? 0 : status === 'pending' ? 0.6 : 1}
      shift={status === 'disputed' ? 1 : 0}
      off={status === 'rejected'}
      closes="sello"
      flight={flight}
      top={{
        label: mine > 0 || alone ? `${c.part}: ${money(mine, currency)}` : `${c.total}: ${money(total, currency)}`,
        children: (
          <BarFace label={mine > 0 || blank ? c.part : c.total} cents={mine > 0 ? mine : total} currency={currency} />
        ),
      }}
      bottom={{
        label: shared ? `${restLabel}: ${money(rest, currency)}` : only,
        children: shared ? (
          <BarFace label={restLabel} cents={rest} currency={currency} />
        ) : (
          <BarFace label={c.part} word={only} />
        ),
      }}
    />
  );
}
