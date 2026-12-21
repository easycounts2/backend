/** Reglas puras de la bandeja bancaria: privacidad, consentimiento y lo que verá el grupo. */
import type { BankConnection, BankTransaction, ConnectionStatus } from './types';

export const CONSENT_DAYS = 180;
export const EXPIRY_WARNING_DAYS = 14;
export const UNDO_SECONDS = 30;

const DAY = 24 * 60 * 60 * 1000;

export function consentExpiry(grantedAt: Date): Date {
  return new Date(grantedAt.getTime() + CONSENT_DAYS * DAY);
}

export function connectionStatus(c: BankConnection | null, now: Date = new Date()): ConnectionStatus {
  if (!c) return 'none';
  if (c.lastError) return 'error';
  const left = new Date(c.consentExpiresAt).getTime() - now.getTime();
  if (left <= 0) return 'expired';
  if (left <= EXPIRY_WARNING_DAYS * DAY) return 'expiring';
  return 'connected';
}

export function daysLeft(c: BankConnection, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((new Date(c.consentExpiresAt).getTime() - now.getTime()) / DAY));
}

/**
 * Concepto saneado para el grupo: sin números de tarjeta, IBAN, referencias ni prefijos del banco.
 * El grupo nunca ve el concepto original.
 */
export function sanitizeConcept(raw: string): string {
  let s = ` ${raw} `;
  s = s.replace(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){2,7}(?:\s?[A-Z0-9]{1,4})?\b/gi, ' '); // IBAN
  s = s.replace(/\b\d{4}[\s*]*[\d*]{4}[\s*]*[\d*]{4}[\s*]*\d{4}\b/g, ' '); // tarjeta (también enmascarada)
  s = s.replace(/[*]{2,}\d*/g, ' ');
  s = s.replace(/\bREF\.?\s*[A-Z0-9-]+/gi, ' ');
  s = s.replace(/\b\d{6,}\b/g, ' '); // referencias largas
  s = s.replace(/\b(COMPRA|PAGO)\s+(TARJ(ETA)?|CON TARJETA)\b/gi, ' ');
  s = s.replace(/\b(RECIBO|TRANSFERENCIA|TRANSF|ADEUDO|CARGO)\b\.?/gi, ' ');
  s = s.replace(/\b(SAU|SA|SL|SLU)\b\.?/g, ' ');
  s = s
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,;:·-]+|[\s.,;:·-]+$/g, '')
    .trim();
  if (!s) return 'Gasto';
  const lower = s.toLocaleLowerCase('es-ES');
  return lower.charAt(0).toLocaleUpperCase('es-ES') + lower.slice(1);
}

/** Lo único que el grupo verá si se comparte este movimiento. */
export interface GroupPreview {
  description: string;
  amountCents: number;
  date: string;
  category: string | null;
  hasReceipt: false;
}

export function previewForGroup(tx: BankTransaction): GroupPreview {
  return {
    description: sanitizeConcept(tx.rawConcept),
    amountCents: Math.abs(tx.amountCents),
    date: tx.date,
    category: tx.suggestedCategory,
    hasReceipt: false,
  };
}

/** Solo los cargos se pueden compartir como gasto; los abonos se quedan en la bandeja privada. */
export const isShareable = (tx: BankTransaction) => tx.amountCents < 0;

export interface InboxState {
  /** Movimientos compartidos: id del movimiento → { grupo, gasto }. */
  shared: Record<string, { groupId: string; expenseId: string; at: string }>;
  /** Movimientos que el usuario ocultó de su bandeja (siguen siendo solo suyos). */
  hidden: string[];
  /** Sugerencias descartadas («No sugerir esto»). */
  dismissed?: string[];
  /** El usuario desactivó todas las sugerencias. */
  suggestionsOff?: boolean;
}

export const emptyInbox: InboxState = { shared: {}, hidden: [], dismissed: [], suggestionsOff: false };

export function visibleInbox(txs: readonly BankTransaction[], state: InboxState, showHidden = false) {
  return txs.filter((tx) => showHidden || !state.hidden.includes(tx.id));
}

/** Hora actual (aislada para poder usarla en manejadores de eventos y en pruebas). */
export const clock = () => Date.now();
