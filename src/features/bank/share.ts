/**
 * Compartir un cargo del banco con un grupo: crea el gasto (pagaste tú, con el reparto acordado del grupo
 * o, si no hay, a partes iguales entre quienes deciden) solo con lo que muestra la vista previa, y lo anota en la bandeja privada.
 * Lo usan el flujo manual (con confirmación) y las reglas automáticas que crea el propio usuario.
 */
import * as Crypto from 'expo-crypto';

import { centsToInput } from '@/domain';
import { deleteExpense, saveExpense } from '@/features/expenses/api';
import { computeDraft, defaultValues } from '@/features/expenses/draft';
import { activeMembers, myMember } from '@/features/groups/rules';
import type { Group } from '@/features/groups/types';

import { DEMO_PREFIX, isDemoId } from './demoProvider';
import { previewForGroup, type InboxState } from './rules';
import { uuidFromHex } from './shareRules';
import { updateInbox } from './store';
import type { BankTransaction } from './types';

/** Misma clave para el mismo movimiento y grupo: aunque se reintente, el servidor crea un solo gasto. */
export async function clientKeyFor(txId: string, groupId: string): Promise<string> {
  const hex = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `bank:${txId}:${groupId}`);
  return uuidFromHex(hex);
}

export function sharePeople(group: Group) {
  return activeMembers(group).filter((m) => m.role !== 'observer');
}

/** El mismo reparto que propone «Añadir gasto»: el acordado del grupo si está completo; si no, a partes iguales. */
export function shareSplit(group: Group, payerId: string, cents: number) {
  const people = sharePeople(group);
  const ids = people.map((p) => p.id);
  const agreed = Object.fromEntries(people.map((p) => [p.id, p.default_basis_points ?? null]));
  const kind = people.reduce((a, p) => a + (p.default_basis_points ?? 0), 0) === 10000 ? 'percent' : 'equal';
  const values = defaultValues(kind, ids, { agreed });
  const draft = {
    description: '',
    amount: centsToInput(cents),
    category: null,
    payerId,
    kind,
    participants: ids,
    values,
  };
  return { kind, ...computeDraft({ ...draft, kind }, group.currency) } as const;
}

export async function shareTransaction(i: {
  tx: BankTransaction;
  group: Group;
  userId: string;
  description?: string;
  clientKey?: string;
}): Promise<{ expenseId: string; inbox: InboxState }> {
  const me = myMember(i.group, i.userId);
  if (!me) throw new Error('No formas parte de este grupo');
  const preview = previewForGroup(i.tx);
  // Lo inventado no sale del dispositivo, y un gasto de verdad no va a un grupo de ejemplo.
  const demo = isDemoId(i.tx.id);
  if (demo !== isDemoId(i.group.id)) throw new Error('Un movimiento de ejemplo solo va a un grupo de ejemplo');
  if (demo) return record(i.userId, i.tx.id, i.group.id, `${DEMO_PREFIX}gasto-${i.tx.id}`);
  const split = shareSplit(i.group, me.id, preview.amountCents);
  if (split.error) throw new Error(split.error);
  const expenseId = await saveExpense({
    groupId: i.group.id,
    description: (i.description ?? preview.description).trim(),
    amountCents: preview.amountCents,
    payers: split.payers,
    shares: split.shares,
    split: split.kind,
    category: preview.category,
    spentAt: preview.date,
    note: null,
    isExtraordinary: false,
    preapprovalId: null,
    clientKey: i.clientKey ?? (await clientKeyFor(i.tx.id, i.group.id)),
  });
  return record(i.userId, i.tx.id, i.group.id, expenseId);
}

async function record(userId: string, txId: string, groupId: string, expenseId: string) {
  const inbox = await updateInbox(userId, (st) => ({
    ...st,
    shared: { ...st.shared, [txId]: { groupId, expenseId, at: new Date().toISOString() } },
  }));
  return { expenseId, inbox };
}

/**
 * Deshacer: borra el gasto del grupo (queda en su historial como borrado) y lo devuelve a la bandeja.
 * Deja de sugerirse y ninguna regla lo vuelve a compartir solo; a mano se puede compartir otra vez.
 */
export async function unshareTransaction(userId: string, txId: string, expenseId: string, reason: string) {
  if (!isDemoId(expenseId)) await deleteExpense(expenseId, reason);
  return updateInbox(userId, (st) => {
    const shared = { ...st.shared };
    delete shared[txId];
    const dismissed = st.dismissed ?? [];
    return { ...st, shared, dismissed: dismissed.includes(txId) ? dismissed : [...dismissed, txId] };
  });
}
