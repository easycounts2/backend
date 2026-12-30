import { StyleSheet, View } from 'react-native';

import { type CurrencyCode } from '@/domain';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { space } from '@/theme';

import { BarFace } from './BarFace';
import { LivingMark } from './LivingMark';
import { useMarkSize } from './useMarkSize';
import { WordBars } from './WordBars';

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
  /** En vez de la barra de abajo, su contorno y este texto: no hay nada al otro lado. */
  outline?: string;
}

/** Símbolo que solo cuenta algo, sin gesto ni acción. Con importes, el anillo mide; con palabras, bastan las barras. */
export function DuoMark({ top, bottom, currency = 'EUR', fraction = 0.5, open = 0, outline }: Props) {
  const money = useMoney();
  const { hidden } = useDiscreet();
  const size = Math.min(useMarkSize(440), 340);
  if (top.word !== undefined && (outline || bottom.word !== undefined))
    return (
      <WordBars
        open={open > 0.5}
        outline={outline}
        top={{ ...top, word: top.word }}
        bottom={{ ...bottom, word: bottom.word ?? '' }}
      />
    );
  const half = (s: Side) => ({
    label: [s.label, s.word ?? money(s.cents ?? 0, currency), s.line].filter(Boolean).join(': '),
    children: <BarFace currency={currency as CurrencyCode} {...s} />,
  });
  return (
    <View style={styles.mark}>
      <LivingMark
        size={size}
        // Con los importes ocultos la proporción también es privada.
        fraction={hidden && top.cents !== undefined ? 0.5 : fraction}
        open={open}
        veiled={!!outline}
        unveil={outline ? { label: outline } : undefined}
        top={half(top)}
        bottom={half(bottom)}
      />
    </View>
  );
}

const styles = StyleSheet.create({ mark: { alignItems: 'center', paddingVertical: space.md } });
