/** Cómo se repartió la última vez el mismo concepto. Sale de los gastos del grupo: no se guarda nada nuevo. */
import { formatBasisPoints } from './draft';
import { normalizeText } from './suggest';
import type { Expense, SplitKind } from './types';

export interface LastSplit {
  kind: Exclude<SplitKind, 'exact'>;
  participants: string[];
  values: Record<string, string>;
}

/**
 * El reparto del gasto más reciente con ese concepto. Los importes exactos no se repiten, porque dependían de
 * aquel total. Tampoco vale si alguien de entonces ya no está: el reparto sería otro.
 */
export function lastSplitFor(
  expenses: readonly Expense[],
  description: string,
  memberIds: readonly string[],
): LastSplit | null {
  const word = normalizeText(description);
  if (word.length < 3) return null;
  const last = expenses
    .filter((e) => e.status !== 'rejected' && normalizeText(e.description) === word)
    .sort((a, b) => b.spent_at.localeCompare(a.spent_at) || b.created_at.localeCompare(a.created_at))[0];
  if (!last || last.split === 'exact') return null;
  const ids = new Set(last.shares.map((s) => s.member_id));
  if (![...ids].every((id) => memberIds.includes(id))) return null;
  const weights = last.shares.map((s) => s.weight ?? 0);
  if (last.split === 'percent' && weights.reduce((a, w) => a + w, 0) !== 10000) return null;
  const values: Record<string, string> = {};
  if (last.split !== 'equal')
    for (const s of last.shares)
      values[s.member_id] = last.split === 'percent' ? formatBasisPoints(s.weight ?? 0) : String(s.weight ?? 0);
  return { kind: last.split, participants: memberIds.filter((id) => ids.has(id)), values };
}

/** ¿Es ya lo que hay puesto? Entonces no hay nada que proponer. */
export function sameSplit(
  a: LastSplit,
  b: { kind: SplitKind; participants: string[]; values: Record<string, string> },
): boolean {
  return (
    a.kind === b.kind &&
    a.participants.length === b.participants.length &&
    a.participants.every((id) => b.participants.includes(id) && (a.kind === 'equal' || a.values[id] === b.values[id]))
  );
}
