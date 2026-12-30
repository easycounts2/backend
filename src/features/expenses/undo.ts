import { deleteExpense, deleteRecurring, getExpense } from './api';
import { removeQueued } from './outboxStore';

/** Lo recién guardado: un gasto del grupo, o uno que aún espera conexión en este dispositivo. */
export type Saved = { id: string; repeats: boolean } | { queued: string };

/**
 * Deshace un gasto recién apuntado. Si ya llegó al grupo se borra como cualquier otro, y el historial lo cuenta:
 * alguien pudo haberlo visto. Si se repite, primero se para la repetición, para que no vuelva solo.
 */
export async function undoSaved(saved: Saved): Promise<void> {
  if ('queued' in saved) {
    if (await removeQueued(saved.queued)) return;
    // Volvió la conexión y ya se envió: aquí no se sabe su identificador, y decir «deshecho» sería mentira.
    throw new Error('ya-enviado');
  }
  if (saved.repeats) {
    const repeating = (await getExpense(saved.id))?.recurring_id;
    if (repeating) await deleteRecurring(repeating);
  }
  await deleteExpense(saved.id);
}
