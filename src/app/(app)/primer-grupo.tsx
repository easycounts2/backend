import * as Crypto from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type HostInstance, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { BarFace, LivingMark, ringSize, useMarkSize } from '@/components/brand';
import { GroupKindIcon } from '@/components/GroupKindIcon';
import { Button, ChipChecks, Columns, Notice, Screen, Text, TextField } from '@/components/ui';
import { Film, type FilmOutcome, filmStore, greetingName } from '@/features/film';
import { createGroup, groupErrorMessage } from '@/features/groups/api';
import { FIRST_KINDS, kindOptions } from '@/features/groups/kinds';
import type { GroupKind } from '@/features/groups/types';
import { onboardingStore } from '@/features/onboarding/store';
import { SafetyAsk } from '@/features/safety/SafetyAsk';
import { useStartSolo } from '@/features/safety/useStartSolo';
import { t } from '@/i18n';
import { analytics, track } from '@/lib/analytics';
import { TEMPLATE_OF } from '@/lib/analytics/mapping';
import { useAuth } from '@/lib/auth';
import { useProfile } from '@/lib/profile';
import { motion, space, step as marks } from '@/theme';

const FIRST = kindOptions.filter((o) => FIRST_KINDS.includes(o.value));
const REST = kindOptions.filter((o) => !FIRST_KINDS.includes(o.value));
/** En el orden de la pantalla, se toquen como se toquen. */
const ORDER = [...FIRST, ...REST].map((o) => o.value);

/** Fuera de línea al llegar: falta la otra persona. Se acerca al elegir y cuadra al crear el grupo. */
const OPEN = 1;
const CHOSEN = 0.35;

type Step = 'who' | 'name' | 'done';

/**
 * La entrada: una decisión por pantalla. Primero para qué (uno o varios), después cómo se llama cada grupo (con una
 * sugerencia puesta). Lo demás (divisa, aprobación previa, reparto) tiene un valor sensato y se
 * cambia luego. Con un grupo acaba en lo siguiente que da valor: invitar o apuntar el primer gasto. Con varios, en la
 * lista, para seguir por el que se quiera.
 *
 * El símbolo no se mueve de sitio en los tres pasos: arriba tú, abajo la otra persona. Nunca el grupo.
 *
 * La primera vez (`?pelicula=1`) la película va encima, y su símbolo aterriza en el de esta pantalla: no
 * hay cambio de ruta ni corte entre una cosa y la otra.
 */
export default function FirstGroup() {
  const { session } = useAuth();
  const { profile } = useProfile();
  const { pelicula } = useLocalSearchParams<{ pelicula?: string }>();
  const [playing, setPlaying] = useState(pelicula === '1');
  const { width, height } = useWindowDimensions();
  // En pantallas bajas se encoge: la pregunta y las opciones tienen que verse sin desplazar.
  const size = Math.min(useMarkSize(440), width >= 1024 ? 440 : Math.max(120, Math.min(320, (height - 380) * 0.65)));
  /** Con el símbolo tan pequeño, «Tú» e «y…» pisaban el anillo. El lector de pantalla los lee igual. */
  const tags = size >= 168;
  const [kinds, setKinds] = useState<GroupKind[]>([]);
  const [more, setMore] = useState(false);
  const [step, setStep] = useState<Step>('who');
  /** Solo lo escrito a mano; si no hay nada, vale la sugerencia. */
  const [typed, setTyped] = useState<Partial<Record<GroupKind, string>>>({});
  /** Los ya creados: si falla uno, reintentar no repite los demás. */
  const [made, setMade] = useState<Partial<Record<GroupKind, string>>>({});
  /** Una clave por grupo y para siempre: un reintento es el mismo envío, no otro grupo. */
  const keys = useRef<Partial<Record<GroupKind, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const solo = useStartSolo();
  const box = useRef<HostInstance>(null);
  const page = useRef<HostInstance>(null);
  const f = t.firstGroup;
  const userId = session?.user.id;
  const me = greetingName(profile?.display_name);
  const target = useMemo(() => ({ ref: box, d: ringSize(size), out: OPEN * marks.apart }), [size]);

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

  const many = kinds.length > 1;
  const pending = kinds.filter((k) => !made[k]);
  const started = pending.length < kinds.length;
  /** Con uno solo se sigue en él; con varios, en la lista. */
  const groupId = many ? undefined : made[kinds[0]];
  const nameOf = (k: GroupKind) => typed[k] ?? t.groups.new.suggested[k];

  function choose(next: GroupKind[]) {
    setKinds(ORDER.filter((k) => next.includes(k)));
    setError(null);
  }

  async function forward() {
    if (busy) return;
    if (!kinds.length) return setError(f.missing);
    if (step === 'who') return setStep('name');
    if (step === 'done') return many ? router.dismissTo('/') : enter('/grupos/[id]/invitar');
    setBusy(true);
    setError(null);
    try {
      for (const kind of pending) {
        const id = await createGroup({
          name: nameOf(kind).trim() || t.groups.new.suggested[kind],
          kind,
          currency: profile?.default_currency ?? 'EUR',
          requiresApproval: kind === 'coparentalidad',
          clientKey: (keys.current[kind] ??= Crypto.randomUUID()),
        });
        setMade((m) => ({ ...m, [kind]: id }));
        const template = TEMPLATE_OF[kind];
        if (kind === kinds[0])
          track('onboarding_completed', { template, skipped_all: false, duration: analytics.stopTimer('onboarding') });
        void Promise.all([analytics.isFirst('group_created'), filmStore.outcome(userId)])
          .then(([first, film]) => track('group_created', { template, first, film }))
          .catch(() => undefined);
      }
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
  // Con varios no se nombra a nadie en concreto: «los demás».
  const other = kinds.length ? f.others[many ? 'otro' : kinds[0]] : f.choose;
  const parenting = kinds.includes('coparentalidad');
  const circle = (
    // Alto fijo: al cuadrar las barras, lo de debajo no salta. Hasta que aterriza el de la película,
    // se le guarda el sitio.
    <View
      ref={box}
      collapsable={false}
      style={{ width: size, height: ringSize(size), alignSelf: 'center', opacity: playing ? 0 : 1 }}>
      <LivingMark
        size={size}
        open={done ? 0 : kinds.length ? CHOSEN : OPEN}
        top={{
          label: me || f.you,
          children: (
            <Words shown={!playing}>
              <BarFace label={me && tags ? f.you : undefined} word={me || f.you} />
            </Words>
          ),
        }}
        bottom={{
          label: `${f.and} ${other}`,
          children: (
            <Words shown={!playing}>
              <BarFace label={tags ? f.and : undefined} word={other} />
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
              // Dice lo que falta antes de tocarlo. Se puede tocar igual: el aviso lo lee el lector de pantalla.
              variant={step === 'who' && !kinds.length ? 'secondary' : 'primary'}
              label={
                step === 'who'
                  ? kinds.length
                    ? f.next
                    : f.pickOne
                  : step === 'name'
                    ? pending.length > 1
                      ? f.submitMany(pending.length)
                      : f.submit
                    : many
                      ? f.seeGroups
                      : f.invite
              }
              loading={busy}
              onPress={() => void forward()}
            />
          }>
          <View style={styles.top}>
            {step === 'name' && !started ? (
              <Button label={f.back} variant="ghost" style={styles.back} onPress={() => setStep('who')} />
            ) : (
              <Text variant="label" tone="muted" style={styles.shrink} numberOfLines={2}>
                {f.hello(me)}
              </Text>
            )}
            {done && !many ? (
              <Button label={f.open} variant="ghost" style={styles.later} onPress={() => enter()} />
            ) : null}
          </View>
          <Columns lead={circle}>
            <View key={step} style={styles.form} accessibilityLiveRegion="polite">
              <Text variant="display" accessibilityRole="header" numberOfLines={3}>
                {step === 'who'
                  ? f.title
                  : step === 'name'
                    ? pending.length > 1
                      ? f.nameTitleMany
                      : f.nameTitle
                    : many
                      ? f.doneMany(kinds.length)
                      : f.doneTitle(nameOf(kinds[0]).trim() || t.groups.new.suggested[kinds[0]])}
              </Text>
              {/* Arriba: debajo de los campos lo tapaba el botón fijo. */}
              <Notice message={error} />
              {step === 'who' ? (
                <>
                  <Text tone="muted">{f.pick}</Text>
                  <ChipChecks
                    label={f.title}
                    options={more ? [...FIRST, ...REST] : FIRST}
                    values={kinds}
                    onChange={choose}
                    icon={(k, color) => <GroupKindIcon kind={k} color={color} size={20} />}
                  />
                  {more ? null : (
                    <Button label={f.more} variant="ghost" style={styles.more} onPress={() => setMore(true)} />
                  )}
                </>
              ) : step === 'name' ? (
                <>
                  {started ? (
                    <Text tone="muted">
                      {kinds
                        .filter((k) => made[k])
                        .map((k) => f.doneTitle(nameOf(k).trim() || t.groups.new.suggested[k]))
                        .join('. ')}
                    </Text>
                  ) : null}
                  {pending.map((k, i) => (
                    <TextField
                      key={k}
                      label={many ? t.groups.kinds[k] : f.name}
                      hint={i === pending.length - 1 ? (pending.length > 1 ? f.nameHintMany : f.nameHint) : undefined}
                      value={nameOf(k)}
                      onChangeText={(v) => setTyped((all) => ({ ...all, [k]: v }))}
                      maxLength={60}
                      selectTextOnFocus
                      returnKeyType="done"
                      onSubmitEditing={many ? undefined : () => void forward()}
                    />
                  ))}
                  {parenting ? <Text tone="muted">{f.sensitive}</Text> : null}
                  {/* Sin red no se puede crear: que nadie se quede encerrado aquí. */}
                  {error ? <Button label={f.seeGroups} variant="ghost" onPress={() => router.dismissTo('/')} /> : null}
                </>
              ) : (
                <>
                  {many ? (
                    <Text tone="muted">{f.doneManyBody}</Text>
                  ) : parenting ? null : (
                    <Text tone="muted">{f.doneBody}</Text>
                  )}
                  {made.coparentalidad ? (
                    <>
                      <SafetyAsk />
                      <Button
                        label={t.safety.solo.action}
                        variant="secondary"
                        loading={solo.busy}
                        onPress={() => void solo.start(made.coparentalidad!)}
                      />
                      <Text variant="caption" tone="muted">
                        {t.safety.solo.hint}
                      </Text>
                      <Notice message={solo.error} />
                    </>
                  ) : many ? null : (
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

/** El símbolo de la película llega sin texto; el de cada barra aparece cuando ya se ha posado. */
function Words({ shown, children }: { shown: boolean; children: ReactNode }) {
  const p = useSharedValue(shown ? 1 : 0);
  useEffect(() => {
    p.set(withTiming(shown ? 1 : 0, { duration: motion.base }));
  }, [p, shown]);
  const style = useAnimatedStyle(() => ({ opacity: p.get() }));
  return <Animated.View style={[StyleSheet.absoluteFill, style]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 48 },
  later: { marginRight: -space.xl },
  back: { marginLeft: -space.xl },
  form: { gap: space.lg },
  more: { alignSelf: 'flex-start', marginLeft: -space.xl },
});
