import { useCallback, useState } from 'react';

import { useAuth } from '@/lib/auth';

import { BANK_READY, SHOW_MOVEMENTS } from './available';
import { createDemoProvider } from './demoProvider';
import { consentExpiry, emptyInbox, type InboxState } from './rules';
import type { ShareRule } from './shareRules';
import { bankStore } from './store';
import type { BankConnection, BankProvider, BankTransaction } from './types';
import { useFocusLoad } from '@/lib/useFocusLoad';

/** Proveedor activo. Hoy solo hay demo; aquí se enchufará el proveedor AISP real (ver PROGRESS.md). */
export function getProvider(): BankProvider {
  return createDemoProvider();
}

async function newConnection(selectedAccountIds?: string[]): Promise<BankConnection> {
  const p = getProvider();
  const now = new Date();
  const accounts = await p.listAccounts();
  return {
    mode: p.mode,
    institutionName: p.institutionName,
    accounts,
    selectedAccountIds: selectedAccountIds ?? accounts.map((a) => a.id),
    consentGrantedAt: now.toISOString(),
    consentExpiresAt: consentExpiry(now).toISOString(),
    lastSyncAt: null,
    lastError: null,
  };
}

const SYNC_DAYS = 60;

function since(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export function useBank() {
  const { session, localPreview } = useAuth();
  // En modo local (sin Supabase) la bandeja de demo funciona igual, guardada con una clave local.
  const userId = session?.user.id ?? (localPreview ? 'local' : null);
  const [connection, setConnection] = useState<BankConnection | null>(null);
  const [transactions, setTransactions] = useState<BankTransaction[]>([]);
  const [inbox, setInbox] = useState<InboxState>(emptyInbox);
  const [rules, setRules] = useState<ShareRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const sync = useCallback(
    async (c: BankConnection | null) => {
      if (!userId || !c) return;
      setSyncing(true);
      try {
        const txs = await getProvider().fetchTransactions(c.selectedAccountIds, since(SYNC_DAYS));
        const next = { ...c, lastSyncAt: new Date().toISOString(), lastError: null };
        await bankStore.setConnection(userId, next);
        setConnection(next);
        setTransactions(txs);
      } catch (e) {
        // Si falla, se dice y se conserva todo: la bandeja y el alta manual siguen funcionando.
        const next = { ...c, lastError: e instanceof Error ? e.message : String(e) };
        await bankStore.setConnection(userId, next);
        setConnection(next);
      } finally {
        setSyncing(false);
      }
    },
    [userId],
  );

  const load = useCallback(async () => {
    if (!userId) {
      // Sin sesión no hay bandeja: nunca dejar el indicador girando.
      setLoading(false);
      return;
    }
    const [saved, s, r, off] = await Promise.all([
      bankStore.getConnection(userId),
      bankStore.getInbox(userId),
      bankStore.getRules(userId),
      bankStore.getSampleOff(userId),
    ]);
    // Sin banco que conectar, se abre ya con los datos de ejemplo: no hay permiso que pedir para datos inventados.
    const sample = SHOW_MOVEMENTS && !BANK_READY && !off && getProvider().mode === 'demo';
    const c = saved ?? (sample ? await newConnection() : null);
    setConnection(c);
    setInbox(s);
    setRules(r);
    setLoading(false);
    if (c && new Date(c.consentExpiresAt) > new Date()) await sync(c);
  }, [userId, sync]);

  useFocusLoad(load);

  async function connect(selectedAccountIds: string[]) {
    if (!userId) return;
    const c = await newConnection(selectedAccountIds);
    await bankStore.setSampleOff(userId, false);
    await bankStore.setConnection(userId, c);
    setConnection(c);
    await sync(c);
  }

  async function disconnect() {
    if (!userId) return;
    await getProvider().revoke();
    await bankStore.clear(userId);
    await bankStore.setSampleOff(userId, true);
    setConnection(null);
    setTransactions([]);
    setInbox(emptyInbox);
    setRules([]);
  }

  async function saveInbox(next: InboxState) {
    if (!userId) return;
    setInbox(next);
    await bankStore.setInbox(userId, next);
  }

  async function saveRules(next: ShareRule[]) {
    if (!userId) return;
    setRules(next);
    await bankStore.setRules(userId, next);
  }

  return {
    userId,
    connection,
    transactions,
    inbox,
    rules,
    saveRules,
    loading,
    syncing,
    connect,
    disconnect,
    sync: () => sync(connection),
    saveInbox,
  };
}
