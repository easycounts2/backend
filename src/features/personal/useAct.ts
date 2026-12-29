import { useRef, useState } from 'react';
import * as Crypto from 'expo-crypto';

import { useToast } from '@/components/ui';
import { expenseErrorMessage } from '@/features/expenses/api';
import { t } from '@/i18n';
import { type Attempt, attemptFor } from '@/lib/attempt';

interface Done {
  message: string;
  undo?: () => Promise<unknown>;
}

/** Guardar algo propio: uno cada vez, con aviso, deshacer y la misma clave si se repite el mismo intento. */
export function useAct(reload: () => Promise<unknown>) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attempt = useRef<Attempt | null>(null);
  const running = useRef(false);

  /** `content` es lo que identifica el intento. Devuelve si ha salido bien. */
  async function act(content: unknown, run: (key: string) => Promise<unknown>, done: Done): Promise<boolean> {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError(null);
    attempt.current = attemptFor(attempt.current, content, () => Crypto.randomUUID());
    try {
      await run(attempt.current.key);
      attempt.current = null;
      await reload();
      const { undo } = done;
      toast({
        message: done.message,
        action: undo && {
          label: t.personal.undo,
          onPress: async () => {
            try {
              await undo();
              await reload();
            } catch (e) {
              toast({ message: expenseErrorMessage(e) });
            }
          },
        },
      });
      return true;
    } catch (e) {
      setError(expenseErrorMessage(e));
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return { act, busy, error, clear: () => setError(null) };
}
