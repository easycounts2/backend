import { useEffect, useRef, useState } from 'react';

import { canWrite, myMember } from '@/features/groups/rules';
import type { Group } from '@/features/groups/types';
import { t } from '@/i18n';

import type { useBank } from './hooks';
import { sameCurrency, shareTransaction, unshareTransaction } from './share';
import { autoShareCandidates } from './shareRules';

type Bank = ReturnType<typeof useBank>;
export interface AutoShared {
  txId: string;
  expenseId: string;
  groupId: string;
}

/**
 * Comparte solo lo que cumplen las reglas «Compartir solo» que creó el usuario, y deja «Deshacer»
 * durante `undoSeconds`. Si algo falla, se queda en la bandeja y no se reintenta en esta sesión.
 */
export function useAutoShare(bank: Bank, groups: readonly Group[], undoSeconds: number) {
  const running = useRef(false);
  const failed = useRef(new Set<string>());
  const [recent, setRecent] = useState<{ items: AutoShared[]; until: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { userId, transactions, rules, inbox, connection, saveInbox } = bank;

  useEffect(() => {
    if (!userId || !connection || running.current || rules.length === 0) return;
    const allowed = groups.filter((g) => !g.archived_at && canWrite(myMember(g, userId)?.role));
    const todo = autoShareCandidates(
      transactions,
      rules,
      inbox,
      allowed.map((g) => g.id),
    ).filter(
      (c) =>
        !failed.current.has(c.tx.id) &&
        sameCurrency(
          c.tx,
          allowed.find((g) => g.id === c.rule.groupId)!,
        ),
    );
    if (todo.length === 0) return;
    running.current = true;
    void (async () => {
      const done: AutoShared[] = [];
      let latest = inbox;
      for (const { tx, rule } of todo) {
        const group = allowed.find((g) => g.id === rule.groupId)!;
        try {
          const r = await shareTransaction({ tx, group, userId });
          latest = r.inbox;
          // Ya estaba en el grupo: no es nuevo, y «Deshacer» no puede borrarlo.
          if (!r.already) done.push({ txId: tx.id, expenseId: r.expenseId, groupId: group.id });
        } catch {
          failed.current.add(tx.id);
          setError(t.movements.autoShare.failed);
        }
      }
      await saveInbox(latest);
      if (done.length > 0) setRecent({ items: done, until: Date.now() + undoSeconds * 1000 });
      running.current = false;
    })();
  }, [userId, connection, transactions, rules, inbox, groups, saveInbox, undoSeconds]);

  async function undo() {
    if (!userId || !recent) return;
    let latest = inbox;
    for (const it of recent.items) {
      latest = await unshareTransaction(userId, it.txId, it.expenseId, t.movements.autoShare.undoReason);
    }
    await saveInbox(latest);
    setRecent({ items: [], until: 0 });
  }

  return { recent, error, undo, clearError: () => setError(null) };
}
