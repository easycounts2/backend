import { useWindowDimensions } from 'react-native';

import { WIDE } from '@/components/ui/Columns';
import { space } from '@/theme';

/**
 * Diámetro del círculo protagonista. En el móvil casi toca los bordes; en escritorio deja a la
 * vista la acción de debajo. `rest` es el alto que ocupa todo lo demás en su columna.
 */
export function useCircleSize(rest = 360): number {
  const { width, height } = useWindowDimensions();
  if (width >= WIDE) return Math.max(300, Math.min(440, height - rest));
  return Math.min(width - space.lg * 2, 420);
}
