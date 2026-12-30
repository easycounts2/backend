/**
 * Formulario de gasto → reparto exacto en céntimos, recalculado en cada pulsación.
 *
 * La pantalla solo guarda textos; aquí se convierten y se reparten con src/domain
 * (método del mayor resto), así que lo que se ve es exactamente lo que se guarda.
 */
import {
  Cents,
  centsToInput,
  formatCents,
  localizeDecimal,
  parseAmount,
  SplitError,
  splitExpense,
  SplitMode,
} from '@/domain';
import { t } from '@/i18n';

import type { Hand } from './hand';
import { itemizedSplit } from './receipt';
import type { ExpensePart, SplitKind } from './types';

/** Una cosa del gasto, con lo que cuesta y para quién es. */
export interface SplitItem {
  key: string;
  name: string;
  amount: string;
  /** null = para todas las personas del gasto. */
  who: string[] | null;
}

export interface ExpenseDraft {
  description: string;
  amount: string;
  category: string | null;
  payerId: string | null;
  /** Varios pagadores: importe que puso cada uno ("40", "44,20"). Null = pagó solo `payerId`. */
  payerAmounts?: Record<string, string> | null;
  kind: SplitKind;
  /** Personas incluidas en el reparto, en el orden del grupo. */
  participants: string[];
  /** Textos por persona según el modo: "33,33" (%), "12,50" (€) o "2" (partes). */
  values: Record<string, string>;
  /** Reparto por cosas: manda sobre `kind` y `values`, y se guarda como importes exactos. */
  items?: SplitItem[] | null;
  /** Qué partes se han escrito a mano: las demás se recalculan solas (`hand.ts`). */
  hand?: Hand;
}

export interface DraftResult {
  total: Cents | null;
  /** Lo que le toca a cada participante, o null si aún no cuadra. */
  split: Record<string, Cents> | null;
  /** Lo que falta (positivo) o sobra (negativo) por asignar: céntimos o puntos básicos. */
  remaining: number | null;
  error: string | null;
  payers: ExpensePart[];
  shares: ExpensePart[];
}

/** "33,33" → 3333 puntos básicos. Máximo dos decimales; null si no es válido. */
export function parsePercent(input: string): number | null {
  const cleaned = input.replace(/[\s%]/g, '').replace(',', '.');
  if (!/^\d{1,3}(\.\d{0,2})?$/.test(cleaned)) return null;
  const [int, dec = ''] = cleaned.split('.');
  const bp = Number(int) * 100 + Number(dec.padEnd(2, '0'));
  return bp <= 10000 ? bp : null;
}

/** "2" → 2 partes (entero de 0 a 99). */
export function parseShares(input: string): number | null {
  const cleaned = input.trim();
  if (!/^\d{1,2}$/.test(cleaned)) return null;
  return Number(cleaned);
}

/** Reparto igualitario de 100 % en puntos básicos sin perder décimas (33,34 / 33,33 / 33,33). */
export function evenPercents(ids: readonly string[]): Record<string, string> {
  if (ids.length === 0) return {};
  const split = splitExpense(10000, { kind: 'equal', members: ids });
  return Object.fromEntries(ids.map((id) => [id, formatBasisPoints(split[id])]));
}

export function formatBasisPoints(bp: number): string {
  const int = Math.floor(bp / 100);
  const dec = bp % 100;
  return dec === 0 ? String(int) : localizeDecimal(`${int}.${String(dec).padStart(2, '0').replace(/0$/, '')}`);
}

function fail(total: Cents | null, error: string, remaining: number | null = null): DraftResult {
  return { total, split: null, remaining, error, payers: [], shares: [] };
}

export function computeDraft(draft: ExpenseDraft, currency = 'EUR'): DraftResult {
  const m = t.expenses.form.errors;
  const total = parseAmount(draft.amount);
  if (total === null || total <= 0) return fail(null, m.amount);
  if (total > 100000000) return fail(total, m.tooHigh);
  let payers: ExpensePart[];
  if (draft.payerAmounts) {
    payers = [];
    for (const [id, raw] of Object.entries(draft.payerAmounts)) {
      const v = raw.trim() === '' ? 0 : parseAmount(raw);
      if (v === null || v < 0) return fail(total, m.exactInvalid);
      if (v > 0) payers.push({ member_id: id, amount_cents: v });
    }
    const paid = payers.reduce((a, p) => a + p.amount_cents, 0);
    if (payers.length === 0) return fail(total, m.payer);
    if (paid !== total) {
      return fail(
        total,
        paid < total
          ? m.payersMissing(formatCents(total - paid, currency))
          : m.payersExtra(formatCents(paid - total, currency)),
      );
    }
  } else {
    if (!draft.payerId) return fail(total, m.payer);
    payers = [{ member_id: draft.payerId, amount_cents: total }];
  }
  const ids = draft.participants;
  if (ids.length === 0) return fail(total, m.participants);

  if (draft.items) return fromItems(draft, draft.items, total, payers, currency);

  let mode: SplitMode;
  let remaining: number | null = null;
  switch (draft.kind) {
    case 'equal':
      mode = { kind: 'equal', members: ids };
      break;
    case 'percent': {
      const bp: Record<string, number> = {};
      for (const id of ids) {
        const raw = draft.values[id] ?? '';
        const v = raw.trim() === '' ? 0 : parsePercent(raw);
        if (v === null) return fail(total, m.percentInvalid);
        bp[id] = v;
      }
      const sum = Object.values(bp).reduce((a, b) => a + b, 0);
      remaining = 10000 - sum;
      if (remaining !== 0) {
        return fail(
          total,
          remaining > 0
            ? m.percentMissing(formatBasisPoints(remaining))
            : m.percentExtra(formatBasisPoints(-remaining)),
          remaining,
        );
      }
      mode = { kind: 'percent', basisPoints: bp };
      break;
    }
    case 'shares': {
      const sh: Record<string, number> = {};
      for (const id of ids) {
        const v = parseShares(draft.values[id] ?? '');
        if (v === null) return fail(total, m.sharesInvalid);
        sh[id] = v;
      }
      if (Object.values(sh).every((v) => v === 0)) return fail(total, m.sharesInvalid);
      mode = { kind: 'shares', shares: sh };
      break;
    }
    case 'exact': {
      const am: Record<string, Cents> = {};
      for (const id of ids) {
        const raw = draft.values[id] ?? '';
        const v = raw.trim() === '' ? 0 : parseAmount(raw);
        if (v === null || v < 0) return fail(total, m.exactInvalid);
        am[id] = v;
      }
      const sum = Object.values(am).reduce((a, b) => a + b, 0);
      remaining = total - sum;
      if (remaining !== 0) {
        return fail(
          total,
          remaining > 0
            ? m.exactMissing(formatCents(remaining, currency))
            : m.exactExtra(formatCents(-remaining, currency)),
          remaining,
        );
      }
      mode = { kind: 'exact', amounts: am };
      break;
    }
  }

  let split: Record<string, Cents>;
  try {
    split = splitExpense(total, mode);
  } catch (e) {
    return fail(total, e instanceof SplitError ? e.message : m.generic);
  }

  const weight = (id: string): number | null => {
    if (draft.kind === 'equal') return 1;
    if (draft.kind === 'percent') return parsePercent(draft.values[id] ?? '') ?? 0;
    if (draft.kind === 'shares') return parseShares(draft.values[id] ?? '');
    return null;
  };

  return {
    total,
    split,
    remaining: draft.kind === 'percent' || draft.kind === 'exact' ? 0 : null,
    error: null,
    payers,
    shares: ids.map((id) => ({ member_id: id, amount_cents: split[id] ?? 0, weight: weight(id) })),
  };
}

/** Lo que suman las cosas escritas; las que aún no tienen precio no cuentan. */
export const itemsTotal = (items: readonly SplitItem[]): Cents =>
  items.reduce((sum, x) => sum + Math.max(parseAmount(x.amount) ?? 0, 0), 0);

function fromItems(
  draft: ExpenseDraft,
  items: readonly SplitItem[],
  total: Cents,
  payers: ExpensePart[],
  currency: string,
): DraftResult {
  const m = t.expenses.form.errors;
  if (items.some((x) => x.amount.trim() !== '' && (parseAmount(x.amount) ?? -1) < 0))
    return fail(total, m.exactInvalid);
  const priced = items.map((x) => ({ description: x.name, amountCents: parseAmount(x.amount) ?? 0 }));
  const split = itemizedSplit(total, priced, Object.fromEntries(items.map((x, i) => [i, x.who])), draft.participants);
  if (!split) return fail(total, m.itemsExtra(formatCents(itemsTotal(items) - total, currency)));
  return {
    total,
    split,
    remaining: 0,
    error: null,
    payers,
    shares: draft.participants.map((id) => ({ member_id: id, amount_cents: split[id], weight: null })),
  };
}

/** Valores iniciales al cambiar de modo, para que el formulario ya cuadre. */
export function defaultValues(
  kind: SplitKind,
  ids: readonly string[],
  opts: { total?: Cents | null; agreed?: Record<string, number | null> } = {},
): Record<string, string> {
  if (kind === 'percent') {
    const agreed = opts.agreed ?? {};
    const agreedSum = ids.reduce((a, id) => a + (agreed[id] ?? 0), 0);
    if (agreedSum === 10000) return Object.fromEntries(ids.map((id) => [id, formatBasisPoints(agreed[id] ?? 0)]));
    return evenPercents(ids);
  }
  if (kind === 'shares') return Object.fromEntries(ids.map((id) => [id, '1']));
  if (kind === 'exact') {
    if (!opts.total || ids.length === 0) return Object.fromEntries(ids.map((id) => [id, '']));
    const split = splitExpense(opts.total, { kind: 'equal', members: ids });
    return Object.fromEntries(ids.map((id) => [id, centsToInput(split[id])]));
  }
  return {};
}

/**
 * Cómo cambia tu saldo con este gasto cuando lo acepten: lo que pusiste menos lo que te toca.
 * Positivo = te deberán más; negativo = deberás más; null si aún no cuadra o no participas.
 */
export function myBalanceEffect(result: DraftResult, memberId: string | null | undefined): Cents | null {
  if (!memberId || !result.split || result.error) return null;
  const paid = result.payers.find((p) => p.member_id === memberId)?.amount_cents ?? 0;
  const share = result.split[memberId] ?? 0;
  if (paid === 0 && share === 0) return null;
  return paid - share;
}
