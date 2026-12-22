import { StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, withTiming } from 'react-native-reanimated';

import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { useMotionAllowed } from '@/lib/motion';
import { curves, motion, radius, space, useTheme } from '@/theme';

import { SplitCircle } from './SplitCircle';

const ease = Easing.bezier(curves.encaje[0], curves.encaje[1], curves.encaje[2], curves.encaje[3]);

/** Entrada 3D: la tarjeta llega inclinada hacia atrás y se endereza. Solo transform y opacity. */
function tiltIn() {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ perspective: 900 }, { rotateX: '28deg' }, { translateY: 24 }] },
    animations: {
      opacity: withTiming(1, { duration: motion.base }),
      transform: [
        { perspective: 900 },
        { rotateX: withTiming('0deg', { duration: motion.slow, easing: ease }) },
        { translateY: withTiming(0, { duration: motion.slow, easing: ease }) },
      ],
    },
  };
}

/**
 * Tarjeta final, como la tarjeta de visita del kit: campo Pino, el círculo encajado, la marca y el lema. Cierra la demo y los vídeos, y
 * «Volver a empezar» lleva al primer fotograma para que la grabación haga bucle sin corte.
 */
export function EndCard({ slogan, restart, onRestart }: { slogan: string; restart: string; onRestart: () => void }) {
  const ok = useMotionAllowed();
  const { pino } = useTheme().fields;
  return (
    <Animated.View
      entering={ok ? tiltIn : FadeIn.duration(motion.reduced)}
      style={[styles.card, { backgroundColor: pino.bg }]}>
      <SplitCircle size={88} top={pino.top} bottom={pino.bottom} />
      <Text variant="display" style={{ color: pino.text }}>
        easycounts
      </Text>
      <Text style={[styles.center, { color: pino.muted }]}>{slogan}</Text>
      <View style={styles.btn}>
        <Button label={restart} tint={{ bg: pino.pill, fg: pino.onPill }} onPress={onRestart} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: space.md, padding: space.xl, borderRadius: radius.panel },
  center: { textAlign: 'center' },
  btn: { alignSelf: 'stretch' },
});
