import { useEffect, useState } from 'react';
import { ActivityIndicator, type ActivityIndicatorProps } from 'react-native';

import { motion, useTheme } from '@/theme';

/**
 * Indicador de carga con el color de marca (el de serie es azul en web y Android).
 * Con `late` solo aparece si la espera se nota: una carga rápida no parpadea.
 */
export function Spinner({ color, late = false, ...rest }: ActivityIndicatorProps & { late?: boolean }) {
  const { colors } = useTheme();
  const [shown, setShown] = useState(!late);
  useEffect(() => {
    if (shown) return;
    const id = setTimeout(() => setShown(true), motion.slow);
    return () => clearTimeout(id);
  }, [shown]);
  return shown ? <ActivityIndicator color={color ?? colors.primary} {...rest} /> : null;
}
