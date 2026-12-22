import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { type HostInstance, Platform, Pressable, StyleSheet, View } from 'react-native';

import { FormHead } from '@/components/FormHead';
import { Button, Rule, Screen, Text } from '@/components/ui';
import { GROUP_KINDS } from '@/features/groups/kinds';
import type { GroupKind } from '@/features/groups/types';
import { Film, filmStore, greetingName } from '@/features/film';
import { emptyAnswers, groupPreset, presetParams, STEPS, type Answers, type Step } from '@/features/onboarding/plan';
import { onboardingStore } from '@/features/onboarding/store';
import { t } from '@/i18n';
import { analytics, type EventProps, track } from '@/lib/analytics';
import { TEMPLATE_OF } from '@/lib/analytics/mapping';
import { useAuth } from '@/lib/auth';
import { useProfile } from '@/lib/profile';
import { space } from '@/theme';

type Option = { value: string; label: string; hint: string };

/**
 * Tres preguntas, todas saltables. Al terminar abre «Nuevo grupo» ya preparado.
 * La primera vez (`?pelicula=1`) la película va encima, y su círculo aterriza en el de esta pantalla:
 * no hay cambio de ruta ni corte entre una cosa y la otra.
 */
export default function Onboarding() {
  const { session } = useAuth();
  const { profile } = useProfile();
  const { pelicula } = useLocalSearchParams<{ pelicula?: string }>();
  const [playing, setPlaying] = useState(pelicula === '1');
  const circle = useRef<HostInstance>(null);
  const page = useRef<HostInstance>(null);
  const userId = session?.user.id;
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Answers>(emptyAnswers);
  const o = t.onboarding;
  const step: Step = STEPS[index];

  // Objetivo 4.3: mediana por debajo de 90 s.
  useEffect(() => {
    if (!playing) analytics.startTimer('onboarding');
  }, [playing]);

  // Vista al empezar, no al terminar: si cierra la app a mitad, no se le repite.
  useEffect(() => {
    if (!playing) return;
    if (userId) void filmStore.markSeen(userId);
    router.setParams({ pelicula: undefined });
  }, [playing, userId]);

  // Mientras se ve la película, lo de debajo no se puede tocar ni leer.
  useEffect(() => {
    if (Platform.OS === 'web') (page.current as unknown as HTMLElement | null)?.toggleAttribute('inert', playing);
  }, [playing]);

  const landed = useCallback(() => setPlaying(false), []);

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
    <View style={styles.flex}>
      <View
        ref={page}
        style={styles.flex}
        accessibilityElementsHidden={playing}
        importantForAccessibility={playing ? 'no-hide-descendants' : 'auto'}>
        <Screen>
          <View style={styles.top}>
            {index > 0 ? <Button label={o.back} variant="ghost" onPress={() => setIndex(index - 1)} /> : <View />}
            <Button label={o.skipAll} variant="ghost" style={styles.skip} onPress={() => void finish(answers, true)} />
          </View>
          <View accessibilityLiveRegion="polite" style={styles.hero}>
            <Text variant="label" tone="muted">
              {o.stepLabel(index + 1, STEPS.length)}
            </Text>
            {/* Con cada respuesta las mitades se acercan. */}
            <FormHead
              title={copy.title}
              body={copy.body}
              left={1 - index / STEPS.length}
              circleRef={circle}
              waiting={playing}
            />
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
      </View>
      {playing ? <Film name={greetingName(profile?.display_name)} target={circle} onDone={landed} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  skip: { marginRight: -space.xl },
  hero: { gap: space.sm },
  option: { gap: 2, paddingVertical: space.lg },
});
