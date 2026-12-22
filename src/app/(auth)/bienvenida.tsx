import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ColorField, OpeningMark, SplitCircle, useSettled, WordWheel } from '@/components/brand';
import { Button, Screen, Text, Wordmark } from '@/components/ui';
import { lang, t } from '@/i18n';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { isBackendConfigured } from '@/lib/env';
import { type FieldName, motion, radius, space, useTheme } from '@/theme';

/** Un campo de color por paso, como las tres plantillas de historia del kit. */
const STEP_FIELD: FieldName[] = ['tiza', 'menta', 'pino'];
const MARK = 112;

/** Bienvenida en 3 pasos: qué es, tu visto bueno y privacidad. Cada paso, un cartel de marca. */
export default function Welcome() {
  const { enterLocalPreview } = useAuth();
  const { fields, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const steps = t.welcome.steps;
  const [step, setStep] = useState(0);
  const last = step === steps.length - 1;
  const current = steps[step];
  const field = fields[STEP_FIELD[step] ?? 'pino'];
  // El texto cambia de color cuando el campo nuevo ya lo cubre.
  const ink = useSettled(field, motion.fast);
  const solid = { bg: ink.pill, fg: ink.onPill };
  const outline = { bg: 'transparent', fg: ink.text, border: ink.muted };
  const plain = { bg: 'transparent', fg: ink.text };
  const [markY, setMarkY] = useState(200);

  useEffect(() => {
    track('welcome_viewed', { lang });
  }, []);

  return (
    <Screen backdrop={<ColorField color={field.bg} origin={{ left: space.xl + MARK / 2, y: insets.top + markY }} />}>
      <StatusBar style={last || scheme === 'dark' ? 'light' : 'dark'} />
      <View style={styles.top}>
        <Wordmark size={24} color={ink.text} top={ink.top} bottom={ink.bottom} />
        {!last ? (
          <Button
            label={t.welcome.skip}
            variant="ghost"
            tint={plain}
            onPress={() => setStep(steps.length - 1)}
            style={styles.skip}
          />
        ) : null}
      </View>

      <View style={styles.hero} accessibilityLiveRegion="polite">
        <View onLayout={(e) => setMarkY(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
          {step === 0 ? (
            <OpeningMark size={MARK} label="easycounts" />
          ) : (
            <StepMark key={step} size={MARK} top={ink.top} bottom={ink.bottom} />
          )}
        </View>
        <Text variant="label" style={{ color: ink.muted }}>
          {t.welcome.stepLabel(step + 1, steps.length)}
        </Text>
        <Text variant="display" accessibilityRole="header" style={{ color: ink.text }}>
          {current.title}
        </Text>
        <Text style={{ color: ink.muted }}>{current.body}</Text>
        {step === 0 ? (
          <WordWheel lead={t.welcome.wheelLead} words={t.welcome.wheel} label={t.welcome.wheelLabel} />
        ) : null}
      </View>

      <View style={styles.actions}>
        <View style={styles.dots} importantForAccessibility="no-hide-descendants">
          {steps.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                { backgroundColor: ink.text, opacity: i === step ? 1 : 0.25 },
                i === step && styles.on,
              ]}
            />
          ))}
        </View>
        {last ? (
          isBackendConfigured ? (
            <>
              <Button label={t.welcome.create} variant="accent" onPress={() => router.push('/registro')} />
              <Button label={t.welcome.login} tint={outline} onPress={() => router.push('/acceso')} />
            </>
          ) : (
            <Button label={t.welcome.localPreview} variant="accent" onPress={enterLocalPreview} />
          )
        ) : (
          <Button label={t.welcome.next} tint={solid} onPress={() => setStep((s) => s + 1)} />
        )}
        <Button label={t.demo.open} variant="ghost" tint={plain} onPress={() => router.push('/demo')} />
        <Text variant="caption" style={{ color: ink.muted }}>
          {t.welcome.legal}
        </Text>
      </View>
    </Screen>
  );
}

/** En cada paso las mitades llegan abiertas y encajan: algo queda decidido o guardado. */
function StepMark({ size, top, bottom }: { size: number; top: string; bottom: string }) {
  const [joined, setJoined] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setJoined(true), motion.slow);
    return () => clearTimeout(id);
  }, []);
  return (
    <SplitCircle
      size={size}
      apart={joined ? 0 : 1}
      shift={joined ? 0 : 0.6}
      settle={joined}
      top={top}
      bottom={bottom}
      label="easycounts"
    />
  );
}

const styles = StyleSheet.create({
  top: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  skip: { paddingHorizontal: space.md },
  hero: { flex: 1, justifyContent: 'center', gap: space.md },
  dots: { flexDirection: 'row', gap: space.sm, marginBottom: space.xs },
  dot: { height: 8, width: 8, borderRadius: radius.pill },
  on: { width: 24 },
  actions: { gap: space.sm, paddingBottom: space.sm },
});
