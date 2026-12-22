import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { useMotionAllowed } from '@/lib/motion';
import { motion, radius, space, useTheme } from '@/theme';

import { ColorField, useSettled } from './ColorField';
import { SplitCircle } from './SplitCircle';

/**
 * Clímax de liquidar: las dos mitades llegan separadas y desalineadas y encajan con un muelle
 * firme. Solo dice «al día» si el pago saldó toda la deuda entre esas dos personas (`cleared`);
 * si fue un pago parcial, las mitades se acercan pero no llegan a cerrarse. Sin confeti.
 */
export function SettleMoment({ cleared, title, seal }: { cleared: boolean; title: string; seal: string }) {
  const ok = useMotionAllowed();
  const { fields } = useTheme();
  const [width, setWidth] = useState(0);
  const [arrived, setArrived] = useState(!ok);

  useEffect(() => {
    if (!ok) {
      haptic(cleared ? 'aldia' : 'sello');
      return;
    }
    // Un fotograma separado para que se vea el viaje, luego el encaje.
    const id = setTimeout(() => {
      setArrived(true);
      haptic(cleared ? 'aldia' : 'sello');
    }, motion.fast);
    return () => clearTimeout(id);
  }, [ok, cleared]);

  // Como en el panel de saldo: pino mientras falta, albaricoque cuando queda saldado.
  const field = arrived && cleared ? fields.alba : fields.pino;
  const ink = useSettled(field, motion.fast);

  return (
    <View style={styles.wrap} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <ColorField color={field.bg} origin={{ left: width / 2, y: 130 }} />
      <SplitCircle
        size={88}
        apart={arrived ? (cleared ? 0 : 0.35) : 1}
        shift={arrived ? (cleared ? 0 : 0.3) : 0.8}
        fold={arrived ? (cleared ? 0 : 0.35) : 1}
        settle={arrived && cleared}
        top={ink.top}
        bottom={ink.bottom}
        label={cleared ? seal : title}
      />
      <Text
        variant="title"
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        style={[styles.center, { color: ink.text }]}>
        {title}
      </Text>
      {cleared ? (
        <Animated.View entering={ok ? FadeIn.delay(motion.climax / 2).duration(motion.base) : undefined}>
          <Text variant="label" style={[styles.center, { color: ink.muted }]}>
            {seal}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.md, padding: space.xl, borderRadius: radius.panel, overflow: 'hidden' },
  center: { textAlign: 'center' },
});
