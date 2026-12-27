import { useCallback, useState } from 'react';

import { useAuth } from '@/lib/auth';

import { createDemoProvider } from './demoProvider';
import { BankError, liveProvider } from './live';
import { emptyInbox, type InboxState } from './rules';
import type { ShareRule } from './shareRules';
import { bankStore } from './store';
import type { BankConnection, BankGrant, BankProvider, BankTransaction } from './types';
import { useFocusLoad } from '@/lib/useFocusLoad';

function providerOf(c: BankConnection, userId: string): BankProvider {
  return c.mode === 'live' ? liveProvider(userId, c.permit) : createDemoProvider();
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
    async (c: BankConnection | null, fresh = false) => {
      if (!userId || !c) return;
      setSyncing(true);
      // Si mientras tanto se desconecta o se conecta otro banco, esta respuesta ya no cuenta.
      const epoch = bankStore.epoch();
      try {
        const txs = await providerOf(c, userId).fetchTransactions(c.selectedAccountIds, since(SYNC_DAYS), fresh);
        if (epoch !== bankStore.epoch()) return;
        const next = { ...c, lastSyncAt: new Date().toISOString(), lastError: null };
        await bankStore.setConnection(userId, next);
        setConnection(next);
        setTransactions(txs);
      } catch (e) {
        if (epoch !== bankStore.epoch()) return;
        // Si falla, se dice y se conserva todo: la bandeja y el alta manual siguen funcionando.
        // Permiso retirado o caducado en el servidor: lo que toca es renovar, no reintentar.
        const gone = e instanceof BankError && e.code === 'caducado';
        const next = gone
          ? { ...c, consentExpiresAt: new Date().toISOString(), lastError: null }
          : { ...c, lastError: e instanceof Error ? e.message : String(e) };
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
    const [c, s, r] = await Promise.all([
      bankStore.getConnection(userId),
      bankStore.getInbox(userId),
      bankStore.getRules(userId),
    ]);
    setConnection(c);
    setInbox(s);
    setRules(r);
    setLoading(false);
    if (c && new Date(c.consentExpiresAt) > new Date()) await sync(c);
  }, [userId, sync]);

  useFocusLoad(load);

  async function connect(grant: BankGrant, selectedAccountIds: string[]) {
    if (!userId) return;
    const c: BankConnection = {
      permit: grant.permit,
      mode: grant.mode,
      institutionName: grant.institutionName,
      accounts: grant.accounts,
      selectedAccountIds,
      consentGrantedAt: new Date().toISOString(),
      consentExpiresAt: grant.expiresAt,
      lastSyncAt: null,
      lastError: null,
    };
    bankStore.newEpoch();
    await bankStore.setConnection(userId, c);
    setConnection(c);
    await sync(c, true);
  }

  /** Si el banco no confirma la baja, falla y no se borra nada: decir «desconectado» sería mentira. */
  async function disconnect(): Promise<boolean> {
    if (!userId || !connection) return true;
    const confirmed = await providerOf(connection, userId).revoke();
    await bankStore.clear(userId);
    setConnection(null);
    setTransactions([]);
    setInbox(emptyInbox);
    setRules([]);
    return confirmed;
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
    sync: () => sync(connection, true),
    saveInbox,
  };
}
