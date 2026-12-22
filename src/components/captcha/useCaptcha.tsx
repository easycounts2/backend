import { useCallback, useState } from 'react';

import { Captcha } from './Captcha';
import { captchaEnabled } from './shared';

/**
 * Para pantallas que llaman a Supabase Auth: pinta el CAPTCHA (si está activo), dice si ya hay token
 * y lo entrega una sola vez (cada token vale para una llamada; después se pide otro).
 */
export function useCaptcha() {
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const onToken = useCallback((t: string | null) => setToken(t), []);
  const take = useCallback((): string | undefined => {
    if (!captchaEnabled) return undefined;
    const current = token ?? undefined;
    setToken(null);
    setResetKey((k) => k + 1);
    return current;
  }, [token]);
  return {
    node: captchaEnabled ? <Captcha onToken={onToken} resetKey={resetKey} /> : null,
    ready: !captchaEnabled || token !== null,
    take,
  };
}
