import { splitExpense } from '@/domain';

import { type DraftResult, type ExpenseDraft, formatBasisPoints } from './draft';

/** La parte igual de cada persona, en puntos básicos. */
export const evenShare = (people: number) => Math.round(10000 / Math.max(people, 1));

/**
 * Lo que cambia en el formulario al dejar tu parte en `bp` puntos básicos con el dedo.
 * El resto se reparte entre los demás en la proporción que ya tenían, y siempre suma 100 %.
 * En la marca de partes iguales vuelve a ser un reparto a partes iguales, no un 33,33 %.
 */
export function dragSplit(
  draft: ExpenseDraft,
  split: NonNullable<DraftResult['split']>,
  me: string,
  bp: number,
): Pick<ExpenseDraft, 'kind' | 'values' | 'hand'> {
  const others = draft.participants.filter((id) => id !== me);
  const had = others.map((id) => split[id] ?? 0);
  const level = Math.max(...had) - Math.min(...had) <= 1;
  if (level && bp === evenShare(draft.participants.length)) return { kind: 'equal', values: {}, hand: undefined };
  const rest = splitExpense(10000 - bp, {
    kind: 'shares',
    shares: Object.fromEntries(others.map((id, i) => [id, level ? 1 : had[i]])),
  });
  return {
    kind: 'percent',
    // Lo puesto con el dedo pasa a ser el punto de partida de lo que se escriba después.
    hand: undefined,
    values: Object.fromEntries(draft.participants.map((id) => [id, formatBasisPoints(id === me ? bp : rest[id])])),
  };
}
