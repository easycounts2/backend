import { useEffect, useRef, useState } from 'react';
import type { StyleProp, TextStyle } from 'react-native';

import { CurrencyCode, formatCents } from '@/domain';
import { countAt, shouldAnimateCount } from '@/lib/countUp';
import { useDiscreet, VEILED } from '@/lib/discreet';
import { useMotionAllowed } from '@/lib/motion';
import { t } from '@/i18n';
import { motion, type TypeVariant, useTheme } from '@/theme';

import { Text } from './Text';

/**
 * Importe que cuenta hasta su nuevo valor cuando cambia (al montar ya sale el real). Los lectores de pantalla oyen solo el valor final.
 * No anima si cambia el signo, si la diferencia es pequeña o con "reducir movimiento" (ver countUp.ts).
 */
export function AnimatedAmount({
  cents,
  currency = 'EUR',
  signed = false,
  variant = 'amount',
  figure = false,
  style,
}: {
  cents: number;
  currency?: CurrencyCode;
  signed?: boolean;
  variant?: TypeVariant;
  /** Cifra protagonista: sin el hueco que las tabulares dejan junto al 1. */
  figure?: boolean;
  /** Tamaño y color propios, si la cifra va sobre un campo de color. */
  style?: StyleProp<TextStyle>;
}) {
  const { colors } = useTheme();
  const ok = useMotionAllowed();
  const { hidden } = useDiscreet();
  // Al montar enseña ya el valor real: nunca un "0,00 €" de paso. Solo se anima al cambiar.
  const [shown, setShown] = useState(cents);
  const from = useRef(cents);

  useEffect(() => {
    const start = from.current;
    if (!ok || !shouldAnimateCount(start, cents)) {
      from.current = cents;
      const id = requestAnimationFrame(() => setShown(cents));
      return () => cancelAnimationFrame(id);
    }
    const t0 = Date.now();
    let id = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - t0) / motion.slow);
      const v = countAt(start, cents, p);
      from.current = v;
      setShown(v);
      if (p < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [cents, ok]);

  // El color y el signo siguen al valor final, no al intermedio.
  const color = !signed || cents === 0 ? colors.text : cents > 0 ? colors.positive : colors.negative;
  const prefix = signed && cents > 0 ? '+' : '';
  const finalLabel = `${prefix}${formatCents(cents, currency)}`;
  if (hidden)
    return (
      <Text variant={variant} tone="muted" style={style} accessibilityLabel={t.design.hiddenAmount}>
        {VEILED}
      </Text>
    );
  return (
    <Text
      variant={variant}
      style={[{ color, fontVariant: [figure ? 'proportional-nums' : 'tabular-nums'] }, style]}
      accessibilityLabel={finalLabel}>
      {prefix}
      {formatCents(shown, currency)}
    </Text>
  );
}
