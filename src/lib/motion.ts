import { useReducedMotion } from 'react-native-reanimated';

/**
 * ¿Podemos animar? Falso si la persona activó "reducir movimiento" en el sistema
 * (iOS, Android o el navegador). Todo componente animado debe respetarlo y saltar al estado final.
 */
export function useMotionAllowed(): boolean {
  return !useReducedMotion();
}
