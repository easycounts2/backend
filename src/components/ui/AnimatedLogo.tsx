import { useEffect, useState } from 'react';

import { Mark } from '@/components/brand/Mark';
import { useMotionAllowed } from '@/lib/motion';
import { motion } from '@/theme';

/**
 * El símbolo que respira una vez: las barras se descolocan un poco y vuelven a cuadrar.
 * Es el del sistema (Mark) en reposo. Cambia `playKey` para repetir.
 * Con «reducir movimiento» se queda quieto.
 */
export function AnimatedLogo({ size = 56, playKey = 0 }: { size?: number; playKey?: number | string }) {
  const ok = useMotionAllowed();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!ok) return;
    const a = setTimeout(() => setOpen(true), 120);
    const b = setTimeout(() => setOpen(false), 120 + motion.slow);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
      setOpen(false);
    };
  }, [ok, playKey]);
  return <Mark size={size} apart={open ? 1 : 0} shift={open ? 1 : 0} label="easycounts" />;
}
