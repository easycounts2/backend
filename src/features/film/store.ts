import AsyncStorage from '@react-native-async-storage/async-storage';

/** Cómo acabó la película la primera vez. */
export type FilmOutcome = 'completed' | 'skipped';

/** Qué pasó con la película en este dispositivo: '1' = empezada; después, cómo acabó. */
const key = (userId: string) => `easycounts.film.${userId}`;

export const filmStore = {
  async isSeen(userId: string): Promise<boolean> {
    try {
      return (await AsyncStorage.getItem(key(userId))) !== null;
    } catch {
      return true; // ante la duda, no molestar
    }
  },
  /** Al empezar, no al terminar: si se cierra la app a mitad, no se repite. */
  markSeen: (userId: string) => AsyncStorage.setItem(key(userId), '1').catch(() => undefined),
  finish: (userId: string, outcome: FilmOutcome) => AsyncStorage.setItem(key(userId), outcome).catch(() => undefined),
  /** Para saber si la película ayuda o estorba a crear el primer grupo. */
  async outcome(userId: string | undefined): Promise<FilmOutcome | 'none'> {
    const v = userId ? await AsyncStorage.getItem(key(userId)).catch(() => null) : null;
    return v === 'completed' || v === 'skipped' ? v : 'none';
  },
};
