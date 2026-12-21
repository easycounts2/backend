/**
 * Bandeja de salida sin conexión para gastos NUEVOS.
 *
 * - Solo altas: cambiar o borrar un gasto existente necesita conexión (así nunca se pisa la versión
 *   que otra persona acaba de cambiar).
 * - Cada alta lleva su clave de cliente: si el primer intento sí llegó al servidor, reenviarla no
 *   duplica el gasto (idempotencia de guardar_gasto).
 * - Se envían en orden. Si falta red, se para y se reintenta más tarde. Si el servidor rechaza una
 *   (por ejemplo, ya no estás en el grupo), se marca con el motivo y la persona decide descartarla.
 * - El gasto en cola aún no existe para el grupo: no cuenta en ningún saldo hasta enviarse.
 */
import type { SaveExpenseInput } from './api';

export interface OutboxItem {
  clientKey: string;
  input: SaveExpenseInput;
  queuedAt: string;
  /** Motivo del rechazo del servidor; la cola no reintenta un rechazo. */
  failed: string | null;
}

/** Errores de red (sin respuesta del servidor) en web, iOS y Android. */
export function isNetworkError(e: unknown): boolean {
  const msg = String((e as { message?: unknown } | null)?.message ?? e ?? '');
  return /network request failed|failed to fetch|load failed|networkerror|network error|internet connection appears to be offline|timed? ?out/i.test(
    msg,
  );
}

export function enqueue(items: readonly OutboxItem[], input: SaveExpenseInput, now: Date = new Date()): OutboxItem[] {
  if (!input.clientKey || input.expenseId) throw new Error('Solo se encolan altas con clave de cliente.');
  if (items.some((x) => x.clientKey === input.clientKey)) return [...items];
  return [...items, { clientKey: input.clientKey, input, queuedAt: now.toISOString(), failed: null }];
}

export interface FlushResult {
  items: OutboxItem[];
  sent: number;
  /** Se paró por falta de red. */
  offline: boolean;
}

export async function flushOutbox(
  items: readonly OutboxItem[],
  save: (input: SaveExpenseInput) => Promise<unknown>,
  describeError: (e: unknown) => string,
): Promise<FlushResult> {
  const left: OutboxItem[] = [];
  let sent = 0;
  let offline = false;
  for (const item of items) {
    if (offline || item.failed) {
      left.push(item);
      continue;
    }
    try {
      await save(item.input);
      sent += 1;
    } catch (e) {
      if (isNetworkError(e)) {
        offline = true;
        left.push(item);
      } else left.push({ ...item, failed: describeError(e) });
    }
  }
  return { items: left, sent, offline };
}

export const discard = (items: readonly OutboxItem[], clientKey: string) =>
  items.filter((x) => x.clientKey !== clientKey);
