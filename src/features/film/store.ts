import AsyncStorage from '@react-native-async-storage/async-storage';

/** Si esta cuenta ya vio (o saltó) la película en este dispositivo. Se marca al empezar. */
const key = (userId: string) => `easycounts.film.${userId}`;

export const filmStore = {
  async isSeen(userId: string): Promise<boolean> {
    try {
      return (await AsyncStorage.getItem(key(userId))) === '1';
    } catch {
      return true; // ante la duda, no molestar
    }
  },
  markSeen: (userId: string) => AsyncStorage.setItem(key(userId), '1').catch(() => undefined),
};
