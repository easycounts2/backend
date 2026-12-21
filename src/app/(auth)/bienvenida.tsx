import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { OpeningMark, WordWheel } from '@/components/brand';
import { AnimatedLogo, Button, Screen, Text, Wordmark } from '@/components/ui';
import { lang, t } from '@/i18n';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { isBackendConfigured } from '@/lib/env';
import { radius, space, useTheme } from '@/theme';

/** Bienvenida en 3 pasos: qué es, banco de solo lectura y privacidad. */
export default function Welcome() {
  const { enterLocalPreview } = useAuth();
  const { colors } = useTheme();
  const steps = t.welcome.steps;
  const [step, setStep] = useState(0);
  const last = step === steps.length - 1;
  const current = steps[step];

  useEffect(() => {
    track('welcome_viewed', { lang });
  }, []);

  return (
    <Screen>
      <View style={styles.top}>
        <Wordmark size={24} />
        {!last ? (
          <Button
            label={t.welcome.skip}
            variant="ghost"
            onPress={() => setStep(steps.length - 1)}
            style={styles.skip}
          />
        ) : null}
      </View>

      <View style={styles.hero} accessibilityLiveRegion="polite">
        {step === 0 ? <OpeningMark size={88} label="easycounts" /> : <AnimatedLogo size={88} playKey={step} />}
        <Text variant="label" tone="muted">
          {t.welcome.stepLabel(step + 1, steps.length)}
        </Text>
        <Text variant="display" style={styles.center} accessibilityRole="header">
          {current.title}
        </Text>
        <Text tone="muted" style={styles.center}>
          {current.body}
        </Text>
        {step === 0 ? (
          <WordWheel lead={t.welcome.wheelLead} words={t.welcome.wheel} label={t.welcome.wheelLabel} />
        ) : null}
        <View style={styles.dots} importantForAccessibility="no-hide-descendants">
          {steps.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                { backgroundColor: i === step ? colors.primary : colors.border, width: i === step ? 22 : 8 },
              ]}
            />
          ))}
        </View>
      </View>

      <View style={styles.actions}>
        {last ? (
          isBackendConfigured ? (
            <>
              <Button label={t.welcome.create} onPress={() => router.push('/registro')} />
              <Button label={t.welcome.login} variant="secondary" onPress={() => router.push('/acceso')} />
            </>
          ) : (
            <Button label={t.welcome.localPreview} onPress={enterLocalPreview} />
          )
        ) : (
          <Button label={t.welcome.next} onPress={() => setStep((s) => s + 1)} />
        )}
        <Button label={t.demo.open} variant="ghost" onPress={() => router.push('/demo')} />
        <Text variant="caption" tone="muted" style={styles.center}>
          {t.welcome.legal}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  skip: { paddingHorizontal: space.md },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg },
  dots: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  dot: { height: 8, borderRadius: radius.pill },
  actions: { gap: space.md, paddingBottom: space.lg },
  center: { textAlign: 'center' },
});
