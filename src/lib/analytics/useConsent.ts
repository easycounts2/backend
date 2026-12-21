import { useCallback, useEffect, useState } from 'react';

import { analytics } from './index';

/** Permiso de métricas en este dispositivo. `null` mientras se lee. */
export function useAnalyticsConsent() {
  const [granted, setGranted] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    analytics
      .getConsent()
      .then((c) => alive && setGranted(c === 'granted'))
      .catch(() => alive && setGranted(false));
    return () => {
      alive = false;
    };
  }, []);
  const set = useCallback(async (v: boolean) => {
    setGranted(v);
    await analytics.setConsent(v);
  }, []);
  return { granted, set };
}
