/**
 * Reparto de un gasto entre participantes.
 *
 * Garantía: la suma de las partes es SIEMPRE exactamente el total.
 * Los céntimos sobrantes se reparten de uno en uno siguiendo el orden
 * de los participantes (método del mayor resto), para que el resultado
 * sea determinista y fácil de explicar a un juez o a un mediador.
 */
import { assertCents, Cents, MoneyError } from './money';

export type MemberId = string;

export type SplitMode =
  /** A partes iguales entre los elegidos. */
  | { kind: 'equal'; members: readonly MemberId[] }
  /** Por porcentaje. Se expresa en puntos básicos: 50 % = 5000. Deben sumar 10000. */
  | { kind: 'percent'; basisPoints: Readonly<Record<MemberId, number>> }
  /** Por partes o pesos: 2 partes, 1 parte… (p. ej. adultos y niños). */
  | { kind: 'shares'; shares: Readonly<Record<MemberId, number>> }
  /** Importes exactos por persona. Deben sumar el total. */
  | { kind: 'exact'; amounts: Readonly<Record<MemberId, Cents>> };

export type Split = Record<MemberId, Cents>;

export class SplitError extends MoneyError {
  constructor(message: string) {
    super(message);
    this.name = 'SplitError';
  }
}

/** Reparte `total` en proporción a `weights` (enteros ≥ 0) sin perder ni un céntimo. */
function allocateByWeights(total: Cents, entries: readonly [MemberId, number][]): Split {
  const weightSum = entries.reduce((acc, [, w]) => acc + w, 0);
  if (weightSum <= 0) throw new SplitError('El reparto necesita al menos un peso mayor que cero.');

  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);

  const base = entries.map(([id, w]) => {
    // El resto, en enteros: con decimales, 4/3 y 1/3 dan restos distintos y el céntimo cambiaba de persona
    // respecto a `private.repartir`, que es la misma cuenta en la base.
    const remainder = (abs * w) % weightSum;
    return { id, floor: (abs * w - remainder) / weightSum, remainder };
  });

  let leftover = abs - base.reduce((acc, b) => acc + b.floor, 0);
  // Mayor resto primero; en empate, se respeta el orden original (sort estable).
  const order = [...base].sort((a, b) => b.remainder - a.remainder);
  for (const item of order) {
    if (leftover === 0) break;
    item.floor += 1;
    leftover -= 1;
  }

  const result: Split = {};
  for (const b of base) result[b.id] = sign * b.floor;
  return result;
}

export function splitExpense(total: Cents, mode: SplitMode): Split {
  assertCents(total, 'total');

  switch (mode.kind) {
    case 'equal': {
      const unique = [...new Set(mode.members)];
      if (unique.length === 0) throw new SplitError('Elige al menos una persona para repartir.');
      return allocateByWeights(
        total,
        unique.map((id) => [id, 1]),
      );
    }

    case 'percent': {
      const entries = Object.entries(mode.basisPoints);
      for (const [, bp] of entries) {
        if (!Number.isInteger(bp) || bp < 0) throw new SplitError('Los porcentajes deben ser positivos.');
      }
      const sum = entries.reduce((acc, [, bp]) => acc + bp, 0);
      if (sum !== 10000) {
        throw new SplitError(`Los porcentajes deben sumar 100 % (ahora suman ${sum / 100} %).`);
      }
      return allocateByWeights(total, entries);
    }

    case 'shares': {
      const entries = Object.entries(mode.shares);
      for (const [, s] of entries) {
        if (!Number.isInteger(s) || s < 0) throw new SplitError('Las partes deben ser números enteros positivos.');
      }
      return allocateByWeights(total, entries);
    }

    case 'exact': {
      const entries = Object.entries(mode.amounts);
      if (entries.length === 0) throw new SplitError('Indica cuánto paga cada persona.');
      for (const [, c] of entries) assertCents(c);
      const sum = entries.reduce((acc, [, c]) => acc + c, 0);
      if (sum !== total) {
        throw new SplitError(
          `Los importes suman ${sum / 100} y el gasto es de ${total / 100}. Faltan o sobran ${(total - sum) / 100}.`,
        );
      }
      return Object.fromEntries(entries);
    }
  }
}
