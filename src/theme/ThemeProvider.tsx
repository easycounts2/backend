import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';

import { useTopEdge } from '@/lib/topEdge';

import { Field, FieldName, fields, Palette, palettes, THEME_KEY } from './tokens';

/** Lo que elige la persona en Perfil: seguir al sistema o forzar claro/oscuro. */
export type ThemePreference = 'system' | 'light' | 'dark';

interface ThemeValue {
  scheme: 'light' | 'dark';
  colors: Palette;
  fields: Record<FieldName, Field>;
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeValue>({
  scheme: 'light',
  colors: palettes.light,
  fields: fields.light,
  preference: 'system',
  setPreference: () => {},
});

export function resolveScheme(pref: ThemePreference, system: string | null | undefined): 'light' | 'dark' {
  if (pref === 'light' || pref === 'dark') return pref;
  return system === 'dark' ? 'dark' : 'light';
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const [preference, setPref] = useState<ThemePreference>('system');

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(THEME_KEY)
      .then((v) => {
        if (alive && (v === 'light' || v === 'dark')) setPref(v);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const setPreference = useCallback((p: ThemePreference) => {
    setPref(p);
    void AsyncStorage.setItem(THEME_KEY, p).catch(() => {});
  }, []);

  const scheme = resolveScheme(preference, system);
  useTopEdge('theme', palettes[scheme].background);
  return (
    <ThemeContext.Provider
      value={{ scheme, colors: palettes[scheme], fields: fields[scheme], preference, setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
