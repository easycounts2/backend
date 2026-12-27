import { useCallback, useRef, useState } from 'react';

import {
  expenseErrorMessage,
  generateRecurring,
  getBalances,
  getExpense,
  listExpenses,
  listPreapprovals,
  listSettlements,
  type MyReceipt,
  myReceipts,
  reviewDeadlines,
} from './api';
import type { BalanceRow, Expense, Preapproval, Settlement } from './types';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { loadWithCache, peek, remember } from '@/lib/offlineCache';

export interface Ledger {
  expenses: Expense[];
  balances: BalanceRow[];
  settlements: Settlement[];
  preapprovals: Preapproval[];
}

const empty: Ledger = { expenses: [], balances: [], settlements: [], preapprovals: [] };

/** Lo que la lista de grupos ya sabe de cada uno: sirve para abrir el grupo y sus gastos sin esperar. */
export function rememberExpenses(expenses: readonly Expense[]): void {
  expenses.forEach((e) => remember(`expense.${e.id}`, e));
}

/** Gastos y saldos recién vistos, sin pagos ni permisos. Quien los use tiene que seguir cargando. */
export const rememberGlance = (groupId: string, expenses: Expense[], balances: BalanceRow[]) => {
  remember(`glance.${groupId}`, { ...empty, expenses, balances });
  rememberExpenses(expenses);
};

/**
 * Todo lo que necesita la pantalla de un grupo, cargado en paralelo al enfocar. Con `glance` se
 * enseña ya lo que se vio en la lista de grupos, mientras `loading` sigue en marcha.
 */
export function useLedger(groupId: string | undefined, { glance = false } = {}) {
  const [seen] = useState(() => (groupId ? peek<Ledger>(`ledger.${groupId}`) : null));
  const [data, setData] = useState<Ledger>(
    () => seen ?? (glance && groupId ? peek<Ledger>(`glance.${groupId}`) : null) ?? empty,
  );
  const [offlineSince, setOfflineSince] = useState<string | null>(null);
  const [loading, setLoading] = useState(!seen);
  /** Ya hay algo que enseñar: si no, reintentar vuelve a mostrar la carga. */
  const shown = useRef(Boolean(seen));
  const [error, setError] = useState<string | null>(null);
  /** Una respuesta lenta no pisa lo que se pidió después. */
  const turn = useRef(0);

  const reload = useCallback(async () => {
    if (!groupId) return;
    const mine = ++turn.current;
    const show = (d: Ledger, since: string | null) => {
      if (mine !== turn.current) return;
      shown.current = true;
      setData(d);
      rememberExpenses(d.expenses);
      setOfflineSince(since);
    };
    try {
      setError(null);
      if (!shown.current) setLoading(true);
      // Primero se apuntan los recurrentes que tocan, para que la lista y los saldos ya los incluyan.
      // Sin conexión se enseña la última copia de este dispositivo.
      const load = async () => {
        await generateRecurring(groupId);
        // Después, los plazos vencidos (urgentes sin recibo y silencio pactado).
        await reviewDeadlines(groupId);
        const [expenses, balances, settlements, preapprovals] = await Promise.all([
          listExpenses(groupId),
          getBalances(groupId),
          listSettlements(groupId),
          listPreapprovals(groupId),
        ]);
        return { expenses, balances, settlements, preapprovals };
      };
      const r = await loadWithCache<Ledger>(`ledger.${groupId}`, load, (d) => show(d, null));
      show(r.data, r.offlineSince);
    } catch (e) {
      if (mine === turn.current) setError(expenseErrorMessage(e));
    } finally {
      if (mine === turn.current) setLoading(false);
    }
  }, [groupId]);

  useFocusLoad(reload);

  return { data, loading, error, offlineSince, reload };
}

/** Los recibos que subí yo a este gasto. Si no se pueden leer no hay nada que ofrecer: el resto de la pantalla sigue. */
export function useMyReceipts(expenseId: string | undefined) {
  const [mine, setMine] = useState<MyReceipt[]>([]);
  const reload = useCallback(async () => {
    if (!expenseId) return;
    setMine(await myReceipts(expenseId).catch(() => []));
  }, [expenseId]);
  useFocusLoad(reload);
  return { mine, reload };
}

export function useExpense(id: string | undefined) {
  const [seen] = useState(() => (id ? peek<Expense>(`expense.${id}`) : null));
  const [data, setData] = useState<Expense | null>(seen);
  const [loading, setLoading] = useState(!seen);
  /** Ya hay algo que enseñar: si no, reintentar vuelve a mostrar la carga. */
  const shown = useRef(Boolean(seen));
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!id) return;
    try {
      setError(null);
      if (!shown.current) setLoading(true);
      const fresh = await getExpense(id);
      shown.current = true;
      setData(fresh);
      remember(`expense.${id}`, fresh);
    } catch (e) {
      setError(expenseErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [id]);
  useFocusLoad(reload);
  return { data, loading, error, reload };
}
