import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type HostInstance, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { CircleFace, LivingCircle, useCircleSize } from '@/components/brand';
import { Button, ChipGroup, Columns, Notice, Screen, Text, TextField } from '@/components/ui';
import { Film, type FilmOutcome, filmStore, greetingName } from '@/features/film';
import { createGroup, groupErrorMessage } from '@/features/groups/api';
import { kindOptions } from '@/features/groups/kinds';
import type { GroupKind } from '@/features/groups/types';
import { onboardingStore } from '@/features/onboarding/store';
import { SafetyAsk } from '@/features/safety/SafetyAsk';
import { useStartSolo } from '@/features/safety/useStartSolo';
import { t } from '@/i18n';
import { analytics, track } from '@/lib/analytics';
import { TEMPLATE_OF } from '@/lib/analytics/mapping';
import { useAuth } from '@/lib/auth';
import { useProfile } from '@/lib/profile';
import { livingCircle, motion, space } from '@/theme';

/** Abierto del todo al llegar: falta la otra mitad. Se acerca al elegir y se cierra al crear el grupo. */
const OPEN = 1;
const CHOSEN = 0.35;

type Step = 'who' | 'name' | 'done';

/**
 * El primer grupo: una decisión por pantalla. Primero con quién, después cómo se llama (con una
 * sugerencia puesta). Lo demás (divisa, aprobación previa, reparto) tiene un valor sensato y se
 * cambia luego. Acaba en lo siguiente que da valor: invitar o apuntar el primer gasto.
 *
 * El círculo no se mueve de sitio en los tres pasos: arriba tú, abajo la otra persona. Nunca el grupo.
 *
 * La primera vez (`?pelicula=1`) la película va encima, y su círculo aterriza en el de esta pantalla: no
 * hay cambio de ruta ni corte entre una cosa y la otra.
 */
export default function FirstGroup() {
  const { session } = useAuth();
  const { profile } = useProfile();
  const { pelicula } = useLocalSearchParams<{ pelicula?: string }>();
  const [playing, setPlaying] = useState(pelicula === '1');
  const { width, height } = useWindowDimensions();
  // En pantallas bajas se encoge: la pregunta y las opciones tienen que verse sin desplazar.
  const size = Math.min(useCircleSize(440), width >= 1024 ? 440 : Math.max(168, Math.min(320, height * 0.35)));
  const [kind, setKind] = useState<GroupKind | null>(null);
  const [step, setStep] = useState<Step>('who');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const solo = useStartSolo();
  const box = useRef<HostInstance>(null);
  const page = useRef<HostInstance>(null);
  const f = t.firstGroup;
  const userId = session?.user.id;
  const me = greetingName(profile?.display_name);
  const target = useMemo(() => ({ ref: box, d: size, gap: livingCircle.closed + OPEN * livingCircle.open }), [size]);

  // Vista al empezar, no al terminar: si cierra la app a mitad, no se le repite.
  useEffect(() => {
    if (!playing) return;
    if (userId) void filmStore.markSeen(userId);
    router.setParams({ pelicula: undefined });
  }, [playing, userId]);

  // Haber llegado aquí ya cuenta: no se vuelve a abrir sola. El tiempo corre desde que se ve.
  useEffect(() => {
    if (playing) return;
    analytics.startTimer('onboarding');
    if (userId) void onboardingStore.markDone(userId);
  }, [playing, userId]);

  // Mientras se ve la película, lo de debajo no se puede tocar ni leer.
  useEffect(() => {
    if (Platform.OS === 'web') (page.current as unknown as HTMLElement | null)?.toggleAttribute('inert', playing);
  }, [playing]);

  const landed = useCallback(
    (outcome: FilmOutcome) => {
      if (userId) void filmStore.finish(userId, outcome);
      setPlaying(false);
    },
    [userId],
  );

  function choose(next: GroupKind) {
    setKind(next);
    // Lo escrito a mano se respeta; la sugerencia cambia con el tipo.
    if (!name || (kind && name === t.groups.new.suggested[kind])) setName(t.groups.new.suggested[next]);
    setError(null);
  }

  async function forward() {
    if (busy) return;
    if (!kind) return setError(f.missing);
    if (step === 'who') return setStep('name');
    if (step === 'done') return enter('/grupos/[id]/invitar');
    setBusy(true);
    setError(null);
    try {
      const id = await createGroup({
        name: name.trim() || t.groups.new.suggested[kind],
        kind,
        currency: profile?.default_currency ?? 'EUR',
        requiresApproval: kind === 'coparentalidad',
      });
      const template = TEMPLATE_OF[kind];
      track('onboarding_completed', { template, skipped_all: false, duration: analytics.stopTimer('onboarding') });
      void Promise.all([analytics.isFirst('group_created'), filmStore.outcome(userId)])
        .then(([first, film]) => track('group_created', { template, first, film }))
        .catch(() => undefined);
      setGroupId(id);
      setStep('done');
    } catch (e) {
      setError(groupErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  /** El grupo queda debajo: al cerrar lo siguiente se vuelve a él, no a esta pantalla. */
  function enter(next?: '/grupos/[id]/invitar' | '/grupos/[id]/gasto/nuevo') {
    if (!groupId) return;
    router.replace({ pathname: '/grupos/[id]', params: { id: groupId } });
    if (next) router.push({ pathname: next, params: { id: groupId } });
  }

  const done = step === 'done';
  const other = kind ? f.others[kind] : f.choose;
  const groupName = name.trim() || (kind ? t.groups.new.suggested[kind] : '');
  const circle = (
    // Alto fijo: al cerrarse el círculo, lo de debajo no salta. Hasta que aterriza el de la película,
    // se le guarda el sitio.
    <View
      ref={box}
      collapsable={false}
      style={{ width: size, height: size * 1.13, alignSelf: 'center', opacity: playing ? 0 : 1 }}>
      <LivingCircle
        size={size}
        open={done ? 0 : kind ? CHOSEN : OPEN}
        top={{
          label: me || f.you,
          children: (
            <Words shown={!playing}>
              <CircleFace size={size} height={size / 2} side="top" label={me ? f.you : undefined} word={me || f.you} />
            </Words>
          ),
        }}
        bottom={{
          label: `${f.and} ${other}`,
          children: (
            <Words shown={!playing}>
              <CircleFace size={size} height={size / 2} side="bottom" label={f.and} word={other} />
            </Words>
          ),
        }}
      />
    </View>
  );

  return (
    <View style={styles.flex}>
      <View
        ref={page}
        style={styles.flex}
        accessibilityElementsHidden={playing}
        importantForAccessibility={playing ? 'no-hide-descendants' : 'auto'}>
        <Screen
          wide
          dock={
            <Button
              label={step === 'who' ? f.next : step === 'name' ? f.submit : f.invite}
              loading={busy}
              onPress={() => void forward()}
            />
          }>
          <View style={styles.top}>
            {step === 'name' ? (
              <Button label={f.back} variant="ghost" style={styles.back} onPress={() => setStep('who')} />
            ) : (
              <Text variant="label" tone="muted" style={styles.shrink} numberOfLines={2}>
                {f.label}
              </Text>
            )}
            {done ? (
              <Button label={f.open} variant="ghost" style={styles.later} onPress={() => enter()} />
            ) : (
              <Button label={f.later} variant="ghost" style={styles.later} onPress={() => router.dismissTo('/')} />
            )}
          </View>
          <Columns lead={circle}>
            <View key={step} style={styles.form} accessibilityLiveRegion="polite">
              <Text variant="display" accessibilityRole="header" numberOfLines={3}>
                {step === 'who' ? f.title : step === 'name' ? f.nameTitle : f.doneTitle(groupName)}
              </Text>
              {step === 'who' ? (
                <>
                  <ChipGroup options={kindOptions} value={(kind ?? '') as GroupKind} onChange={choose} />
                  <Notice message={error} />
                  <Button label={f.custom} variant="ghost" onPress={() => router.push('/empezar')} />
                </>
              ) : step === 'name' ? (
                <>
                  <TextField
                    label={f.name}
                    hint={f.nameHint}
                    value={name}
                    onChangeText={setName}
                    maxLength={60}
                    selectTextOnFocus
                    returnKeyType="done"
                    onSubmitEditing={() => void forward()}
                  />
                  {kind === 'coparentalidad' ? <Text tone="muted">{f.sensitive}</Text> : null}
                  <Notice message={error} />
                </>
              ) : (
                <>
                  {kind === 'coparentalidad' ? null : <Text tone="muted">{f.doneBody}</Text>}
                  {kind === 'coparentalidad' && groupId ? (
                    <>
                      <SafetyAsk />
                      <Button
                        label={t.safety.solo.action}
                        variant="secondary"
                        loading={solo.busy}
                        onPress={() => void solo.start(groupId)}
                      />
                      <Text variant="caption" tone="muted">
                        {t.safety.solo.hint}
                      </Text>
                      <Notice message={solo.error} />
                    </>
                  ) : (
                    <Button label={f.expense} variant="secondary" onPress={() => enter('/grupos/[id]/gasto/nuevo')} />
                  )}
                </>
              )}
            </View>
          </Columns>
        </Screen>
      </View>
      {playing ? <Film name={me} target={target} onDone={landed} /> : null}
    </View>
  );
}

/** El círculo de la película llega sin texto; el de cada mitad aparece cuando ya se ha posado. */
function Words({ shown, children }: { shown: boolean; children: ReactNode }) {
  const p = useSharedValue(shown ? 1 : 0);
  useEffect(() => {
    p.set(withTiming(shown ? 1 : 0, { duration: motion.base }));
  }, [p, shown]);
  const style = useAnimatedStyle(() => ({ opacity: p.get() }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 48 },
  later: { marginRight: -space.xl },
  back: { marginLeft: -space.xl },
  form: { gap: space.lg },
});
