import { useEffect, useState } from 'react';

import { SplitCircle } from '@/components/brand/SplitCircle';
import { useMotionAllowed } from '@/lib/motion';
import { motion } from '@/theme';

/**
 * El símbolo que respira una vez: las mitades se separan un poco y vuelven a encajar.
 * Es el círculo partido del sistema (SplitCircle) en reposo. Cambia `playKey` para repetir.
 * Con «reducir movimiento» se queda quieto.
 */
export function AnimatedLogo({
  size = 56,
  playKey = 0,
  top,
  bottom,
}: {
  size?: number;
  playKey?: number | string;
  top?: string;
  bottom?: string;
}) {
  const ok = useMotionAllowed();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!ok) return;
    const a = setTimeout(() => setOpen(true), 120);
    const b = setTimeout(() => setOpen(false), 120 + motion.base);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
      setOpen(false);
    };
  }, [ok, playKey]);
  return <SplitCircle size={size} apart={open ? 0.35 : 0} top={top} bottom={bottom} label="easycounts" />;
}
