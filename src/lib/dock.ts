import { NavigationContext } from 'expo-router/react-navigation';
import { useContext, useEffect, useSyncExternalStore } from 'react';

/**
 * Si la pantalla que se ve tiene su propia acción fija. Con una, «+» sigue en su sitio y funciona, pero en calma:
 * en cada pantalla hay una sola cosa que llama.
 */
const docked = new Set<object>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((fn) => fn());

export function useDock(on: boolean) {
  const nav = useContext(NavigationContext);
  useEffect(() => {
    if (!on) return;
    const me = {};
    const add = () => {
      docked.add(me);
      tell();
    };
    const drop = () => {
      if (docked.delete(me)) tell();
    };
    // Las pantallas de debajo siguen montadas: solo cuenta la que se está viendo.
    if (!nav || nav.isFocused()) add();
    const off = nav ? [nav.addListener('focus', add), nav.addListener('blur', drop)] : [];
    return () => {
      off.forEach((fn) => fn());
      drop();
    };
  }, [nav, on]);
}

export const useDocked = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    () => docked.size > 0,
    () => false,
  );
