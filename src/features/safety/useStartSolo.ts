import { router } from 'expo-router';
import { useState } from 'react';

import { addMemberWithoutAccount, groupErrorMessage } from '@/features/groups/api';
import { t } from '@/i18n';

/**
 * Llevar las cuentas a solas: la otra persona entra como alguien sin cuenta, así el reparto y el saldo
 * salen bien desde el primer gasto y nadie recibe ningún aviso. Si un día se la invita, puede quedarse con
 * ese sitio y su historial.
 */
export function useStartSolo() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function start(groupId: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await addMemberWithoutAccount(groupId, t.safety.solo.other);
      router.dismissTo({ pathname: '/grupos/[id]', params: { id: groupId } });
      router.push({ pathname: '/grupos/[id]/gasto/nuevo', params: { id: groupId } });
    } catch (e) {
      setError(groupErrorMessage(e));
      setBusy(false);
    }
  }
  return { start, busy, error };
}
