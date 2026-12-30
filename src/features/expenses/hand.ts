/**
 * Escribir la parte de una persona y que el resto se ajuste solo.
 *
 * Lo escrito a mano no se mueve; lo que falta hasta el total se reparte entre las demás, en la proporción
 * que tenían. Si ya se han escrito todas, cede la que se escribió hace más tiempo.
 */
import { centsToInput, parseAmount, splitExpense } from '@/domain';

import { defaultValues, type ExpenseDraft, formatBasisPoints, parsePercent } from './draft';
import type { SplitKind } from './types';

export interface Hand {
  /** Escritas a mano, de la más antigua a la más reciente. */
  touched: string[];
  /** La proporción de partida: escribir «6» de camino a «65» no puede cambiarla. */
  base: Record<string, number>;
}

type Shares = Pick<ExpenseDraft, 'values' | 'hand'>;

const read = (kind: SplitKind, text = '') => (kind === 'percent' ? parsePercent(text) : parseAmount(text));
const write = (kind: SplitKind, n: number) => (kind === 'percent' ? formatBasisPoints(n) : centsToInput(n));
const whole = (draft: Pick<ExpenseDraft, 'kind' | 'amount'>) => {
  if (draft.kind === 'percent') return 10000;
  const total = parseAmount(draft.amount);
  return total && total > 0 && total <= 100000000 ? total : null;
};

/** Ajusta las que no se han escrito para que todo sume el total. */
function settle(draft: ExpenseDraft, values: Record<string, string>, hand: Hand): Shares {
  const { kind, participants } = draft;
  const total = whole(draft);
  const free = participants.filter((id) => !hand.touched.includes(id));
  if (total === null || !free.length) return { values, hand };
  let rest = total;
  for (const id of hand.touched) {
    const n = values[id]?.trim() ? read(kind, values[id]) : 0;
    if (n === null || n < 0) return { values, hand }; // a medio escribir: no se mueve nada
    rest -= n;
  }
  // Se han pasado del total: el resto queda a cero y el formulario dice cuánto sobra.
  if (rest < 0) return { values: { ...values, ...Object.fromEntries(free.map((id) => [id, write(kind, 0)])) }, hand };
  const had = free.map((id) => hand.base[id] ?? 0);
  const level = Math.max(...had) - Math.min(...had) <= 1;
  // Peso por resto tiene que caber en un entero exacto: con importes enormes, la proporción va en euros.
  const scale = Math.max(...had) > 10_000_000 ? 100 : 1;
  const parts = splitExpense(rest, {
    kind: 'shares',
    shares: Object.fromEntries(free.map((id, i) => [id, level ? 1 : Math.round(had[i] / scale)])),
  });
  return { values: { ...values, ...Object.fromEntries(free.map((id) => [id, write(kind, parts[id])])) }, hand };
}

/** Se escribe la parte de una persona. Por partes no hay nada que ajustar: el total no depende de ellas. */
export function typeShare(draft: ExpenseDraft, id: string, text: string): Shares {
  const values = { ...draft.values, [id]: text };
  if (draft.kind !== 'percent' && draft.kind !== 'exact') return { values, hand: draft.hand };
  const base =
    draft.hand?.base ?? Object.fromEntries(draft.participants.map((x) => [x, read(draft.kind, draft.values[x]) ?? 0]));
  let touched = [...(draft.hand?.touched ?? []).filter((x) => x !== id && draft.participants.includes(x)), id];
  if (touched.length === draft.participants.length && touched.length > 1) touched = touched.slice(1);
  return settle(draft, values, { touched, base });
}

/**
 * Cambia el importe. Los importes fijos que propuso la app lo siguen; los que ya venían puestos (un gasto
 * guardado) no se tocan: se avisa de lo que falta o sobra.
 */
export function typeAmount(draft: ExpenseDraft, amount: string): Pick<ExpenseDraft, 'amount'> & Partial<Shares> {
  if (draft.items || draft.kind !== 'exact' || !draft.hand) return { amount };
  return { amount, ...settle({ ...draft, amount }, draft.values, draft.hand) };
}

/** Otra manera de repartir u otras personas: se empieza de nuevo, y ya cuadra. */
export function freshSplit(
  kind: SplitKind,
  participants: string[],
  opts: Parameters<typeof defaultValues>[2] = {},
): Pick<ExpenseDraft, 'kind' | 'participants' | 'values' | 'items' | 'hand'> {
  const values = defaultValues(kind, participants, opts);
  const base = kind === 'percent' ? Object.fromEntries(participants.map((x) => [x, read(kind, values[x]) ?? 0])) : {};
  return { kind, participants, values, items: null, hand: { touched: [], base } };
}
