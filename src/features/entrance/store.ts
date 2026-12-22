import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@/lib/supabase';

const key = (userId: string) => `easycounts.entrada.${userId}`;
export type FilmOutcome = 'completed' | 'skipped';

export const entranceStore = {
  async seen(userId: string): Promise<boolean> {
    try {
      return (await AsyncStorage.getItem(key(userId))) !== null;
    } catch {
      return true; // ante la duda, no molestar
    }
  },
  /** Se apunta al empezar, no al acabar: recargar a mitad no la repite. También en la cuenta, para otros dispositivos. */
  async markSeen(userId: string) {
    await AsyncStorage.setItem(key(userId), 'none').catch(() => undefined);
    await supabase?.auth.updateUser({ data: { entrada_vista: true } }).catch(() => undefined);
  },
  setOutcome: (userId: string, o: FilmOutcome) => AsyncStorage.setItem(key(userId), o).catch(() => undefined),
  async outcome(userId: string): Promise<FilmOutcome | 'none'> {
    const v = await AsyncStorage.getItem(key(userId)).catch(() => null);
    return v === 'completed' || v === 'skipped' ? v : 'none';
  },
};
