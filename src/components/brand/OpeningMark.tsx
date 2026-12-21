import { useEffect, useState } from 'react';

import { useMotionAllowed } from '@/lib/motion';
import { motion } from '@/theme';

import { SplitCircle } from './SplitCircle';

/**
 * Apertura: las dos mitades llegan desde lejos, desalineadas, y encajan en el logo. Dice la
 * promesa de la app sin palabras («cada uno lo suyo, y cuadra»). Una vez por visita, < 1 s.
 */
export function OpeningMark({ size = 72, label }: { size?: number; label?: string }) {
  const ok = useMotionAllowed();
  const [joined, setJoined] = useState(!ok);
  useEffect(() => {
    if (!ok) return;
    const id = setTimeout(() => setJoined(true), motion.fast);
    return () => clearTimeout(id);
  }, [ok]);
  return <SplitCircle size={size} apart={joined ? 0 : 1} shift={joined ? 0 : 1} settle={joined} label={label} />;
}
