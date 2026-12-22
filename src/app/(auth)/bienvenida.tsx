import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { chordHeight, CircleFace, LivingCircle } from '@/components/brand';
import { Button, Screen, Text, Wordmark } from '@/components/ui';
import { lang, t } from '@/i18n';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { isBackendConfigured } from '@/lib/env';
import { radius, space, useTheme } from '@/theme';

/** Ejemplo del primer paso: 84,20 € entre tres. Tu parte son 28,07 € y el corte está ahí. */
const EXAMPLE = { mine: 2807, total: 8420 };

/**
 * Bienvenida: el mismo círculo cuenta las tres ideas. Se corta por tu parte, espera tu visto
 * bueno y oculta la mitad privada. Se avanza con el botón o juntando las mitades.
 */
export default function Welcome() {
  const { enterLocalPreview } = useAuth();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const w = t.welcome;
  const [step, setStep] = useState(0);
  const last = step === w.steps.length - 1;
  const current = w.steps[step];
  // En pantallas pequeñas, letra un paso menor.
  const small = height < 700;
  const size = Math.max(200, Math.min(width - space.xl * 2, height - 570, 380));
  const next = () => setStep((s) => Math.min(s + 1, w.steps.length - 1));

  useEffect(() => {
    track('welcome_viewed', { lang });
  }, []);

  const fraction = step === 0 ? EXAMPLE.mine / EXAMPLE.total : 0.5;
  const cut = chordHeight(size, fraction);
  const face = { size, height: cut };
  const low = { size, height: size - cut };

  // Fijas abajo: con cualquier alto de pantalla, lo que hay que tocar está a la vista.
  const actions = (
    <View style={styles.actions}>
      <View
        style={styles.dots}
        accessible
        accessibilityRole="image"
        accessibilityLabel={w.stepLabel(step + 1, w.steps.length)}>
        {w.steps.map((_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              { backgroundColor: colors.text, opacity: i === step ? 1 : 0.2 },
              i === step && styles.on,
            ]}
          />
        ))}
      </View>
      {!last ? (
        <>
          <Button label={w.next} onPress={next} />
          <Button label={t.demo.open} variant="ghost" onPress={() => router.push('/demo')} />
        </>
      ) : isBackendConfigured ? (
        <>
          <Button label={w.create} onPress={() => router.push('/registro')} />
          <Button label={w.login} variant="ghost" onPress={() => router.push('/acceso')} />
        </>
      ) : (
        <Button label={w.localPreview} onPress={enterLocalPreview} />
      )}
    </View>
  );

  return (
    <Screen dock={actions}>
      <View style={styles.top}>
        <Wordmark size={24} />
        {!last ? (
          <Button label={w.skip} variant="ghost" onPress={() => setStep(w.steps.length - 1)} style={styles.skip} />
        ) : null}
      </View>

      <View style={[styles.hero, small && styles.tight]} accessibilityLiveRegion="polite">
        <Text variant={small ? 'title' : 'display'} accessibilityRole="header" style={small ? null : styles.title}>
          {current.title}
        </Text>
        <LivingCircle
          key={step}
          size={size}
          fraction={fraction}
          open={step === 0 ? 0.3 : step === 1 ? 1 : 0.4}
          veiled={last}
          onJoin={last ? undefined : next}
          top={{
            label: w.circle[step].top,
            children:
              step === 0 ? (
                <CircleFace {...face} side="top" label={t.circle.part} cents={EXAMPLE.mine} />
              ) : (
                <CircleFace {...face} side="top" label={w.circle[step].topLabel} word={w.circle[step].top} />
              ),
          }}
          bottom={{
            label: w.circle[step].bottom,
            onPress: last ? undefined : next,
            children:
              step === 0 ? (
                <CircleFace
                  {...low}
                  side="bottom"
                  label={t.circle.rest(2)}
                  cents={EXAMPLE.total - EXAMPLE.mine}
                  hint={w.join}
                />
              ) : (
                <CircleFace
                  {...low}
                  side="bottom"
                  label={w.circle[step].bottomLabel}
                  word={w.circle[step].bottom}
                  hint={w.join}
                />
              ),
          }}
          unveil={{ label: w.circle[2].bottom }}
        />
        <Text tone="muted">{current.body}</Text>
        {last && isBackendConfigured ? (
          <Text variant="caption" tone="muted" style={styles.center}>
            {w.legal}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  skip: { paddingHorizontal: space.sm, marginRight: -space.sm },
  hero: { flex: 1, justifyContent: 'center', gap: space.xl },
  tight: { gap: space.md },
  // Tres líneas siempre: el círculo no salta al pasar de paso.
  title: { minHeight: 132, textAlignVertical: 'bottom' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space.sm, marginBottom: space.sm },
  dot: { height: 8, width: 8, borderRadius: radius.pill },
  on: { width: 24 },
  actions: { gap: space.sm },
  center: { textAlign: 'center' },
});
