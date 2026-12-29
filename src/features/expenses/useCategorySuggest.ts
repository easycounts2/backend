import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { isCategory } from './categories';
import { remember, type CategoryMemory } from './suggest';

const ENABLED_KEY = 'easycounts.catsuggest.enabled.v1';
const MEMORY_KEY = 'easycounts.catsuggest.memory.v1';

/** Solo guarda palabras con categorías válidas: lo leído del almacenamiento no se da por bueno. */
function parseMemory(raw: string | null): CategoryMemory {
  try {
    const obj = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const out: CategoryMemory = {};
    for (const [k, v] of Object.entries(obj)) if (typeof v === 'string' && isCategory(v)) out[k] = v;
    return out;
  } catch {
    return {};
  }
}

/**
 * Sugerencia de categoría: activada por defecto, se apaga en Ajustes y entonces se borra lo aprendido.
 * Lo aprendido se queda en este dispositivo; no se envía a ningún sitio.
 */
export function useCategorySuggest() {
  const [enabled, setEnabledState] = useState<boolean | null>(null);
  const [memory, setMemory] = useState<CategoryMemory>({});

  useEffect(() => {
    let alive = true;
    void Promise.all([AsyncStorage.getItem(ENABLED_KEY), AsyncStorage.getItem(MEMORY_KEY)])
      .then(([e, m]) => {
        if (!alive) return;
        setEnabledState(e !== 'off');
        setMemory(parseMemory(m));
      })
      .catch(() => alive && setEnabledState(true));
    return () => {
      alive = false;
    };
  }, []);

  const setEnabled = useCallback(async (v: boolean) => {
    setEnabledState(v);
    await AsyncStorage.setItem(ENABLED_KEY, v ? 'on' : 'off');
    if (!v) {
      setMemory({});
      await AsyncStorage.removeItem(MEMORY_KEY);
    }
  }, []);

  const learn = useCallback(
    async (description: string, category: string | null) => {
      if (!enabled || !isCategory(category)) return;
      const next = remember(parseMemory(await AsyncStorage.getItem(MEMORY_KEY)), description, category);
      setMemory(next);
      await AsyncStorage.setItem(MEMORY_KEY, JSON.stringify(next));
    },
    [enabled],
  );

  return { enabled, memory, setEnabled, learn };
}
