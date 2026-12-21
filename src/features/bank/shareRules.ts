/**
 * Reglas personales para compartir desde el banco (solo en este dispositivo, solo las ve su dueño).
 * - «Sugerir»: el movimiento aparece con una sugerencia explicada; compartir sigue siendo un toque tuyo.
 * - «Compartir automáticamente»: solo porque tú creaste la regla, nunca hacia atrás (solo movimientos
 *   desde el día de la regla) y siempre con «Deshacer».
 * También hay sugerencias aprendidas de lo que ya compartiste, explicadas y desactivables.
 */
import { isShareable, sanitizeConcept, type InboxState } from './rules';
import type { BankTransaction } from './types';

export type ShareAction = 'suggest' | 'auto';

export interface ShareRule {
  id: string;
  /** Texto que tiene que aparecer en el concepto saneado (sin mayúsculas ni acentos). Null = cualquiera. */
  merchant: string | null;
  category: string | null;
  /** Solo cargos hasta este importe (céntimos, en positivo). Null = cualquiera. */
  maxAmountCents: number | null;
  groupId: string;
  action: ShareAction;
  createdAt: string;
}

export type SuggestionReason = { kind: 'rule'; rule: ShareRule } | { kind: 'history'; merchant: string };

export interface Suggestion {
  groupId: string;
  reason: SuggestionReason;
}

/** «Mercadona Valencia» → «mercadona valencia» (sin acentos), para comparar comercios. */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es-ES')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Comercio de un movimiento: su concepto saneado y normalizado. */
export const merchantOf = (tx: BankTransaction) => normalizeText(sanitizeConcept(tx.rawConcept));

export function ruleMatches(rule: ShareRule, tx: BankTransaction): boolean {
  if (!isShareable(tx)) return false;
  if (rule.merchant && !merchantOf(tx).includes(normalizeText(rule.merchant))) return false;
  if (rule.category && rule.category !== tx.suggestedCategory) return false;
  if (rule.maxAmountCents !== null && Math.abs(tx.amountCents) > rule.maxAmountCents) return false;
  return true;
}

const specificity = (r: ShareRule) => (r.merchant ? 4 : 0) + (r.category ? 2 : 0) + (r.maxAmountCents !== null ? 1 : 0);

/** La regla más concreta que cumple el movimiento (comercio > categoría > importe; empate: la más antigua). */
export function matchShareRule(tx: BankTransaction, rules: readonly ShareRule[]): ShareRule | null {
  const fits = rules.filter((r) => ruleMatches(r, tx));
  fits.sort((a, b) => specificity(b) - specificity(a) || (a.createdAt < b.createdAt ? -1 : 1));
  return fits[0] ?? null;
}

/** Qué movimientos se compartirían solos: regla «auto», desde el día de la regla, sin compartir ni ocultar. */
export function autoShareCandidates(
  txs: readonly BankTransaction[],
  rules: readonly ShareRule[],
  inbox: InboxState,
  allowedGroups: readonly string[],
): { tx: BankTransaction; rule: ShareRule }[] {
  const out: { tx: BankTransaction; rule: ShareRule }[] = [];
  for (const tx of txs) {
    // Lo deshecho o descartado no se vuelve a compartir solo.
    if (inbox.shared[tx.id] || inbox.hidden.includes(tx.id) || inbox.dismissed?.includes(tx.id)) continue;
    const rule = matchShareRule(tx, rules);
    if (!rule || rule.action !== 'auto' || !allowedGroups.includes(rule.groupId)) continue;
    if (tx.date < rule.createdAt.slice(0, 10)) continue;
    out.push({ tx, rule });
  }
  return out;
}

/**
 * Sugerencia para un movimiento sin compartir, siempre con su motivo. Null si no hay ninguna,
 * si el usuario las desactivó o descartó esta.
 */
export function suggestionFor(
  tx: BankTransaction,
  rules: readonly ShareRule[],
  inbox: InboxState,
  txs: readonly BankTransaction[],
  allowedGroups: readonly string[],
): Suggestion | null {
  if (!isShareable(tx) || inbox.shared[tx.id] || inbox.hidden.includes(tx.id)) return null;
  if (inbox.suggestionsOff || inbox.dismissed?.includes(tx.id)) return null;
  const rule = matchShareRule(tx, rules);
  if (rule && allowedGroups.includes(rule.groupId)) return { groupId: rule.groupId, reason: { kind: 'rule', rule } };
  if (rule) return null;
  // Aprendida: el último movimiento del mismo comercio que compartiste, con el mismo grupo.
  const merchant = merchantOf(tx);
  let last: { groupId: string; at: string } | null = null;
  for (const other of txs) {
    const shared = inbox.shared[other.id];
    if (!shared || other.id === tx.id || merchantOf(other) !== merchant) continue;
    if (!last || shared.at > last.at) last = { groupId: shared.groupId, at: shared.at };
  }
  if (last && allowedGroups.includes(last.groupId)) {
    return { groupId: last.groupId, reason: { kind: 'history', merchant: sanitizeConcept(tx.rawConcept) } };
  }
  return null;
}

/** Clave de cliente estable para un movimiento (UUID a partir de un hash hex): el servidor no duplica. */
export function uuidFromHex(hex: string): string {
  const h = hex
    .replace(/[^0-9a-f]/gi, '')
    .toLowerCase()
    .padEnd(32, '0')
    .slice(0, 32);
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
