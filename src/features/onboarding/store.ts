import AsyncStorage from '@react-native-async-storage/async-storage';

/** Si ya se hizo (o se saltó) el onboarding en este dispositivo para esta cuenta. */
const key = (userId: string) => `easycounts.onboarding.${userId}`;

export const onboardingStore = {
  async isDone(userId: string): Promise<boolean> {
    try {
      return (await AsyncStorage.getItem(key(userId))) === '1';
    } catch {
      return true; // ante la duda, no molestar
    }
  },
  markDone: (userId: string) => AsyncStorage.setItem(key(userId), '1').catch(() => undefined),
};
