import { router, Stack } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormHead } from '@/components/FormHead';
import { UpButton } from '@/components/UpButton';
import { Button, Rule, Screen, Text } from '@/components/ui';
import { GROUP_KINDS } from '@/features/groups/kinds';
import type { GroupKind } from '@/features/groups/types';
import { emptyAnswers, groupPreset, presetParams, STEPS, type Answers, type Step } from '@/features/onboarding/plan';
import { onboardingStore } from '@/features/onboarding/store';
import { t } from '@/i18n';
import { analytics, type EventProps, track } from '@/lib/analytics';
import { TEMPLATE_OF } from '@/lib/analytics/mapping';
import { useAuth } from '@/lib/auth';
import { goBackOr } from '@/lib/upFrom';
import { space, useTheme } from '@/theme';

type Option = { value: string; label: string; hint: string };

/** Unas pocas preguntas, todas saltables. Al terminar abre «Nuevo grupo» ya preparado. */
export default function Onboarding() {
  const { session } = useAuth();
  const { colors } = useTheme();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Answers>(emptyAnswers);
  const o = t.onboarding;
  const step: Step = STEPS[index];

  // Objetivo 4.3: mediana por debajo de 90 s.
  useEffect(() => {
    analytics.startTimer('onboarding');
  }, []);

  async function finish(final: Answers, skippedAll: boolean) {
    const preset = groupPreset(final);
    if (session) await onboardingStore.markDone(session.user.id);
    track('onboarding_completed', {
      template: TEMPLATE_OF[preset.kind],
      skipped_all: skippedAll,
      duration: analytics.stopTimer('onboarding'),
    });
    router.replace({ pathname: '/grupos/nuevo', params: presetParams(preset) });
  }

  function answer(value: string | null) {
    const next = { ...answers, [step]: value } as Answers;
    const tracked = step === 'who' && value ? TEMPLATE_OF[value as GroupKind] : value;
    track('onboarding_answered', {
      step,
      answer: (tracked ?? undefined) as EventProps<'onboarding_answered'>['answer'],
      skipped: value === null,
    });
    setAnswers(next);
    if (index === STEPS.length - 1) void finish(next, false);
    else setIndex(index + 1);
  }

  const options: Option[] =
    step === 'who'
      ? GROUP_KINDS.map((k) => ({ value: k, label: t.groups.kinds[k], hint: t.groups.kindHints[k] }))
      : step === 'split'
        ? [
            { value: 'equal', label: o.split.equal, hint: o.split.equalHint },
            { value: 'percent', label: o.split.percent, hint: o.split.percentHint },
          ]
        : [
            { value: 'manual', label: o.start.manual, hint: o.start.manualHint },
            { value: 'bank', label: o.start.bank, hint: o.start.bankHint },
          ];
  const copy = o[step];

  return (
    <Screen>
      {/* La flecha recorre las preguntas hacia atrás; en la primera, sale. */}
      <Stack.Screen
        options={{
          headerLeft: () => (
            <UpButton color={colors.primary} onPress={() => (index > 0 ? setIndex(index - 1) : goBackOr('/'))} />
          ),
        }}
      />
      <View style={styles.top}>
        <Button label={o.skipAll} variant="ghost" style={styles.skip} onPress={() => void finish(answers, true)} />
      </View>
      <View accessibilityLiveRegion="polite" style={styles.hero}>
        <Text variant="label" tone="muted">
          {o.stepLabel(index + 1, STEPS.length)}
        </Text>
        {/* Con cada respuesta las barras se alinean un poco más. */}
        <FormHead title={copy.title} body={copy.body} left={1 - index / STEPS.length} />
      </View>
      <View>
        {options.map((opt) => (
          <Fragment key={opt.value}>
            <Rule />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${opt.label}. ${opt.hint}`}
              onPress={() => answer(opt.value)}
              style={({ pressed }) => [styles.option, { opacity: pressed ? 0.6 : 1 }]}>
              <Text variant="heading">{opt.label}</Text>
              <Text tone="muted">{opt.hint}</Text>
            </Pressable>
          </Fragment>
        ))}
        <Rule />
      </View>
      <Button label={o.skip} variant="ghost" onPress={() => answer(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', minHeight: 44 },
  skip: { marginRight: -space.xl },
  hero: { gap: space.sm },
  option: { gap: 2, paddingVertical: space.lg },
});
