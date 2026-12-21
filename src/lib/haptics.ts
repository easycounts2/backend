import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * Tres toques, ni uno más: la vibración acompaña a un cambio que la persona ya ve.
 *   paso    → seleccionar (cambiar quién paga, un chip, el reparto)
 *   sello   → algo queda decidido (aceptar un gasto)
 *   aldia   → liquidar y quedar al día
 * En web no hace nada. Los fallos se ignoran: la vibración nunca bloquea una acción.
 */
export type Haptic = 'paso' | 'sello' | 'aldia';

export function haptic(kind: Haptic): void {
  if (Platform.OS === 'web') return;
  const run =
    kind === 'paso'
      ? Haptics.selectionAsync()
      : kind === 'sello'
        ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  run.catch(() => undefined);
}
