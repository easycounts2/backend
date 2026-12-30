/** La cuenta del reparto, para enseñarla: cuánto sale por persona y quién pone los céntimos que sobran. */
import type { Cents } from '@/domain';

import type { DraftResult } from './draft';

export interface SplitMath {
  /** A partes iguales: lo que pone cada persona antes de repartir los céntimos sueltos. */
  each: Cents | null;
  /** Personas que ponen algo. */
  people: number;
  /** Quién pone un céntimo más, por el redondeo. */
  extra: string[];
}

/** null si no hay cuenta que enseñar: aún no cuadra, o los importes se han escrito a mano. */
export function splitMath(result: DraftResult): SplitMath | null {
  const { total, split, shares } = result;
  if (!total || !split || result.error) return null;
  const weights = shares.map((s) => s.weight ?? 0);
  const sum = weights.reduce((a, w) => a + w, 0);
  if (!sum) return null;
  const floor = weights.map((w) => (total * w - ((total * w) % sum)) / sum);
  const counting = weights.filter((w) => w > 0);
  return {
    each: counting.every((w) => w === counting[0]) ? Math.min(...floor.filter((_, i) => weights[i] > 0)) : null,
    people: counting.length,
    extra: shares.filter((s, i) => s.amount_cents > floor[i]).map((s) => s.member_id),
  };
}
