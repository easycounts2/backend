import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/ui/Text';
import { useMotionAllowed } from '@/lib/motion';
import { curves, motion, space, type as typeScale } from '@/theme';

const ease = Easing.bezier(curves.reparto[0], curves.reparto[1], curves.reparto[2], curves.reparto[3]);
/** Tiempo que cada palabra se queda en el foco. */
const HOLD = 1000;

function Word({ word, index, pos, line }: { word: string; index: number; pos: { value: number }; line: number }) {
  const style = useAnimatedStyle(() => {
    const d = Math.min(1, Math.abs(index - pos.value));
    return { opacity: 1 - d * 0.35, transform: [{ scale: 1 - d * 0.2 }] };
  });
  return (
    <Animated.View style={[{ height: line, justifyContent: 'center', transformOrigin: 'left center' }, style]}>
      <Text variant="heading" numberOfLines={1}>
        {word}
      </Text>
    </Animated.View>
  );
}

/**
 * Rueda de palabras: «Cuentas claras para» + el piso, la pareja, un viaje… La palabra en foco
 * va a tamaño completo; las vecinas, más pequeñas (el melocotón ya está en el círculo). Da una sola vuelta (menos de 5 s) y se para en la primera:
 * nada se mueve solo indefinidamente. Con «reducir movimiento», muestra la primera palabra quieta.
 */
export function WordWheel({ lead, words, label }: { lead: string; words: readonly string[]; label: string }) {
  const ok = useMotionAllowed();
  const line = typeScale.heading.lineHeight + space.xs;
  const list = [...words, words[0]];
  const pos = useSharedValue(0);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!ok || step >= words.length) return;
    const id = setTimeout(() => setStep((s) => s + 1), HOLD);
    return () => clearTimeout(id);
  }, [ok, step, words.length]);

  useEffect(() => {
    pos.set(ok ? withTiming(step, { duration: motion.base, easing: ease }) : step);
  }, [ok, step, pos]);

  const roll = useAnimatedStyle(() => ({ transform: [{ translateY: line - pos.value * line }] }));

  return (
    <View style={styles.row}>
      {/* Para lectores de pantalla, la frase completa; la rueda es solo visual. */}
      <Text style={styles.srOnly}>{label}</Text>
      <Text variant="label" tone="muted" aria-hidden importantForAccessibility="no">
        {lead}
      </Text>
      <View style={styles.wheel} aria-hidden importantForAccessibility="no-hide-descendants">
        <View style={{ height: line * 3, overflow: 'hidden', minWidth: 200 }}>
          <Animated.View style={roll}>
            {list.map((w, i) => (
              <Word key={`${w}-${i}`} word={w} index={i} pos={pos} line={line} />
            ))}
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'flex-start', gap: space.xs },
  wheel: { flexDirection: 'row', alignItems: 'flex-start' },
  srOnly: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
