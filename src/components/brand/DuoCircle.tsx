import { StyleSheet, View } from 'react-native';

import { type CurrencyCode } from '@/domain';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { space } from '@/theme';

import { CircleFace, FACE_MIN } from './CircleFace';
import { chordHeight } from './geometry';
import { LivingCircle } from './LivingCircle';
import { useCircleSize } from './useCircleSize';

interface Side {
  label: string;
  word?: string;
  cents?: number;
  line?: string | null;
}

interface Props {
  top: Side;
  bottom: Side;
  currency?: string;
  fraction?: number;
  open?: number;
  /** En vez de la mitad de abajo, su contorno y este texto: no hay nada al otro lado. */
  outline?: string;
}

/** Círculo que solo cuenta algo: dos lados, sin gesto ni acción. */
export function DuoCircle({ top, bottom, currency = 'EUR', fraction = 0.5, open = 0, outline }: Props) {
  const money = useMoney();
  const { hidden } = useDiscreet();
  const size = Math.min(useCircleSize(440), 320);
  const cut = hidden && top.cents !== undefined ? 0.5 : fraction;
  const height = chordHeight(size, cut);
  const half = (side: 'top' | 'bottom', h: number, s: Side) => ({
    label: [s.label, s.word ?? money(s.cents ?? 0, currency), s.line].filter(Boolean).join(': '),
    children:
      h >= FACE_MIN ? (
        <CircleFace size={size} height={h} side={side} currency={currency as CurrencyCode} {...s} />
      ) : null,
  });
  return (
    <View style={styles.circle}>
      <LivingCircle
        size={size}
        fraction={cut}
        open={open}
        veiled={!!outline}
        unveil={outline ? { label: outline } : undefined}
        top={half('top', height, top)}
        bottom={half('bottom', size - height, bottom)}
      />
    </View>
  );
}

const styles = StyleSheet.create({ circle: { alignItems: 'center', paddingVertical: space.md } });
