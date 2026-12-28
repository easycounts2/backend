/**
 * Compartir un cargo del banco con un grupo: crea el gasto (pagaste tú, a partes iguales entre quienes
 * deciden) solo con lo que muestra la vista previa, y lo anota en la bandeja privada.
 * Lo usan el flujo manual (con confirmación) y las reglas automáticas que crea el propio usuario.
 */
import * as Crypto from 'expo-crypto';

import { splitExpense } from '@/domain';
import { deleteExpense, saveExpense } from '@/features/expenses/api';
import { activeMembers, myMember } from '@/features/groups/rules';
import type { Group } from '@/features/groups/types';
import { t } from '@/i18n';
import { supabase } from '@/lib/supabase';

import { previewForGroup, type InboxState } from './rules';
import { uuidFromHex } from './shareRules';
import { updateInbox } from './store';
import type { BankTransaction } from './types';

/**
 * Misma clave para el mismo movimiento y grupo: aunque se reintente, el servidor crea un solo gasto. `again` cuenta las
 * veces que se compartió y se borró: volver a compartir lo borrado sí es un gasto nuevo.
 */
export async function clientKeyFor(txId: string, groupId: string, again = 0): Promise<string> {
  const hex = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    again ? `bank:${txId}:${groupId}:${again}` : `bank:${txId}:${groupId}`,
  );
  return uuidFromHex(hex);
}

const AGAIN = 10;
/**
 * La clave que toca, preguntando al servidor: lo que este móvil recuerda se pierde al desconectar o al cambiar de móvil.
 * Si el cargo ya está en el grupo, devuelve ese gasto.
 */
export async function nextKey(txId: string, groupId: string): Promise<{ key: string; already: string | null }> {
  const keys = await Promise.all(Array.from({ length: AGAIN }, (_, n) => clientKeyFor(txId, groupId, n)));
  if (!supabase) return { key: keys[0], already: null };
  const { data, error } = await supabase
    .from('expenses')
    .select('id, client_key, deleted_at')
    .eq('group_id', groupId)
    .in('client_key', keys);
  if (error) throw error;
  const live = data.find((e) => !e.deleted_at);
  const free = keys.find((k) => !data.some((e) => e.client_key === k));
  return { key: free ?? Crypto.randomUUID(), already: live?.id ?? null };
}

/** El grupo solo admite cargos en su moneda: el importe se copia tal cual, sin cambio. */
export const sameCurrency = (tx: BankTransaction, group: Group) => tx.currency === group.currency;

export function sharePeople(group: Group) {
  return activeMembers(group).filter((m) => m.role !== 'observer');
}

export async function shareTransaction(i: {
  tx: BankTransaction;
  group: Group;
  userId: string;
  description?: string;
}): Promise<{ expenseId: string; inbox: InboxState; already: boolean }> {
  const me = myMember(i.group, i.userId);
  if (!me) throw new Error('No formas parte de este grupo');
  if (!sameCurrency(i.tx, i.group)) throw new Error(t.movements.shareFlow.otherCurrency(i.tx.currency));
  const { key, already } = await nextKey(i.tx.id, i.group.id);
  const preview = previewForGroup(i.tx);
  const people = sharePeople(i.group);
  const split = splitExpense(preview.amountCents, { kind: 'equal', members: people.map((p) => p.id) });
  const expenseId =
    already ??
    (await saveExpense({
      groupId: i.group.id,
      description: (i.description ?? preview.description).trim(),
      amountCents: preview.amountCents,
      payers: [{ member_id: me.id, amount_cents: preview.amountCents }],
      shares: people.map((p) => ({ member_id: p.id, amount_cents: split[p.id] ?? 0 })),
      split: 'equal',
      category: preview.category,
      spentAt: preview.date,
      note: null,
      isExtraordinary: false,
      preapprovalId: null,
      clientKey: key,
    }));
  const inbox = await updateInbox(i.userId, (st) => ({
    ...st,
    shared: { ...st.shared, [i.tx.id]: { groupId: i.group.id, expenseId, at: new Date().toISOString() } },
  }));
  return { expenseId, inbox, already: already !== null };
}

/**
 * Deshacer: borra el gasto del grupo (queda en su historial como borrado) y lo devuelve a la bandeja.
 * Deja de sugerirse y ninguna regla lo vuelve a compartir solo; a mano se puede compartir otra vez.
 */
export async function unshareTransaction(userId: string, txId: string, expenseId: string, reason: string) {
  await deleteExpense(expenseId, reason);
  return updateInbox(userId, (st) => {
    const shared = { ...st.shared };
    delete shared[txId];
    const dismissed = st.dismissed ?? [];
    return { ...st, shared, dismissed: dismissed.includes(txId) ? dismissed : [...dismissed, txId] };
  });
}
