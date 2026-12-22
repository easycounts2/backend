import { createContext, type PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { type CurrencyCode, formatCents } from '@/domain';
import { lang } from '@/i18n';

import { secureStorage } from './secureStorage';

const KEY = 'easycounts.discreet';

type Discreet = { hidden: boolean; toggle: () => void };
const Ctx = createContext<Discreet>({ hidden: false, toggle: () => undefined });

/**
 * Modo discreto: oculta los importes en pantalla (en el metro, enseñando el móvil). Se guarda
 * solo en este dispositivo. No cambia ningún dato: es un velo, no un filtro.
 */
export function DiscreetProvider({ children }: PropsWithChildren) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let alive = true;
    secureStorage
      .getItem(KEY)
      .then((v) => {
        if (alive && v === '1') setHidden(true);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const toggle = useCallback(() => {
    setHidden((h) => {
      const next = !h;
      secureStorage.setItem(KEY, next ? '1' : '0').catch(() => undefined);
      return next;
    });
  }, []);
  const value = useMemo(() => ({ hidden, toggle }), [hidden, toggle]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useDiscreet = () => useContext(Ctx);

/** Lo que se ve en lugar de un importe con el velo puesto. Misma anchura aproximada. */
export const VEILED = lang === 'en' ? '€•••.••' : '•••,•• €';

/** Formateador de importes que respeta el modo discreto. Para pantallas de consulta, no formularios. */
export function useMoney(): (cents: number, currency?: string) => string {
  const { hidden } = useDiscreet();
  return useCallback(
    (cents: number, currency = 'EUR') => (hidden ? VEILED : formatCents(cents, currency as CurrencyCode)),
    [hidden],
  );
}
