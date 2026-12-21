import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import {
  expenseErrorMessage,
  generateRecurring,
  getBalances,
  getExpense,
  listExpenses,
  listPreapprovals,
  listSettlements,
  reviewDeadlines,
} from './api';
import type { BalanceRow, Expense, Preapproval, Settlement } from './types';

export interface Ledger {
  expenses: Expense[];
  balances: BalanceRow[];
  settlements: Settlement[];
  preapprovals: Preapproval[];
}

const empty: Ledger = { expenses: [], balances: [], settlements: [], preapprovals: [] };

/** Todo lo que necesita la pantalla de un grupo, cargado en paralelo al enfocar. */
export function useLedger(groupId: string | undefined) {
  const [data, setData] = useState<Ledger>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!groupId) return;
    try {
      setError(null);
      // Primero se apuntan los recurrentes que tocan, para que la lista y los saldos ya los incluyan.
      await generateRecurring(groupId);
      // Después, los plazos vencidos (urgentes sin recibo y silencio pactado).
      await reviewDeadlines(groupId);
      const [expenses, balances, settlements, preapprovals] = await Promise.all([
        listExpenses(groupId),
        getBalances(groupId),
        listSettlements(groupId),
        listPreapprovals(groupId),
      ]);
      setData({ expenses, balances, settlements, preapprovals });
    } catch (e) {
      setError(expenseErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  return { data, loading, error, reload };
}

export function useExpense(id: string | undefined) {
  const [data, setData] = useState<Expense | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!id) return;
    try {
      setError(null);
      setData(await getExpense(id));
    } catch (e) {
      setError(expenseErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  return { data, loading, error, reload };
}
