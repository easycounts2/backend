import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useState } from 'react';

import { useFocusLoad } from '@/lib/useFocusLoad';

import type { RulesAgreement } from './agreement';
import { expenseErrorMessage, getAgreement } from './api';

const laterKey = (groupId: string) => `easycounts.acuerdo-luego.${groupId}`;

/** «Prefiero que se pregunte»: no se vuelve a sacar en el grupo hasta que las reglas cambien. Solo en este dispositivo. */
export const leaveForLater = (groupId: string, hash: string) =>
  AsyncStorage.setItem(laterKey(groupId), hash).catch(() => undefined);

export function useAgreement(groupId: string | undefined) {
  const [agreement, setAgreement] = useState<RulesAgreement | null>(null);
  const [later, setLater] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!groupId) return;
    try {
      const a = await getAgreement(groupId);
      setLater((await AsyncStorage.getItem(laterKey(groupId)).catch(() => null)) === a.hash);
      setAgreement(a);
      setError(null);
    } catch (e) {
      setError(expenseErrorMessage(e));
    }
  }, [groupId]);
  useFocusLoad(reload);
  return { agreement, later, error, reload };
}
