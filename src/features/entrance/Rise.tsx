import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';

import { Text } from '@/components/ui/Text';
import { fonts } from '@/theme';

import { clamp01, type Cue, settleCurve } from './timeline';

const IN = 460;
const OUT = 240;
const STEP = 90;
/** Aire bajo la línea base para que g, p e y no se corten contra la máscara. */
const TAIL = 0.14;

interface RiseProps {
  clock: SharedValue<number>;
  /** 1 = visible; baja a 0 al saltar o al terminar. */
  stage: SharedValue<number>;
  cue: Cue;
  still: boolean;
  delay?: number;
  /** Alto de la línea: el texto sube desde detrás de su propia línea. */
  height: number;
  children: ReactNode;
}

/** Una línea que sube desde detrás de su base y se va por arriba. Sin movimiento, aparece y desaparece. */
export function Rise({ clock, stage, cue, still, delay = 0, height, children }: RiseProps) {
  const style = useAnimatedStyle(() => {
    const t = clock.get();
    const a = clamp01((t - cue[0] - delay) / IN);
    const b = clamp01((t - cue[1] + OUT - delay / 3) / OUT);
    if (still) return { opacity: Math.min(clamp01(a * 2), 1 - b) * stage.get(), transform: [{ translateY: 0 }] };
    return {
      opacity: (a > 0 && b < 1 ? 1 : 0) * stage.get(),
      transform: [{ translateY: (1 - settleCurve(a) - b * b) * height * (1.05 + TAIL) }],
    };
  });
  return (
    <View style={[styles.mask, { minHeight: height, paddingBottom: height * TAIL, marginBottom: -height * TAIL }]}>
      <Animated.View style={style}>{children}</Animated.View>
    </View>
  );
}

export interface PhraseLine {
  text: string;
  size: number;
  color: string;
}

interface PhraseProps extends Omit<RiseProps, 'height' | 'children' | 'delay'> {
  lines: readonly PhraseLine[];
  /** Cursor al final de la última línea, como en la película: el nombre se acaba de escribir. */
  caret?: string;
  center?: boolean;
  delay?: number;
}

/** Frase enorme, línea a línea: cada una sube detrás de la anterior. La palabra que importa, más grande. */
export function Phrase({ lines, caret, center, delay = 0, ...rise }: PhraseProps) {
  return (
    <View style={center ? styles.center : undefined}>
      {lines.map(({ text, size, color }, i) => {
        const height = Math.round(size * 1.12);
        const last = i === lines.length - 1;
        return (
          <Rise key={text + i} {...rise} delay={delay + i * STEP} height={height}>
            <View style={styles.row}>
              <Text
                maxFontSizeMultiplier={1}
                numberOfLines={1}
                style={{
                  fontFamily: fonts.bold,
                  fontSize: size,
                  lineHeight: height,
                  letterSpacing: size * -0.045,
                  color,
                  // Los descendentes y la última letra no se recortan con el interletraje negativo.
                  paddingRight: size * 0.05,
                }}>
                {text}
              </Text>
              {caret && last ? (
                <View style={{ width: Math.max(3, size * 0.055), height: size * 0.92, backgroundColor: caret }} />
              ) : null}
            </View>
          </Rise>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  mask: { overflow: 'hidden' },
  center: { alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
});
