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
import { t } from '@/i18n';
import { analytics, track } from '@/lib/analytics';
import { TEMPLATE_OF } from '@/lib/analytics/mapping';
import { useAuth } from '@/lib/auth';
import { useProfile } from '@/lib/profile';
import { livingCircle, motion, space } from '@/theme';

/** Abierto del todo al llegar: falta la otra mitad. Se acerca al elegir y se cierra al crear el grupo. */
const OPEN = 1;
const CHOSEN = 0.35;

/**
 * «Crear mi primer grupo». Arriba tú, abajo con quién. Una decisión y listo; lo demás (divisa,
 * aprobación previa, reparto) tiene un valor sensato y se cambia luego.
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
  const size = Math.min(useCircleSize(440), width >= 1024 ? 440 : Math.max(168, Math.min(320, height * 0.38)));
  const [kind, setKind] = useState<GroupKind | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
    setError(null);
  }

  async function submit() {
    if (busy) return;
    if (!kind) return setError(f.missing);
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
      // Se ve encajar y se pasa a lo siguiente: invitar.
      setDone(true);
      setTimeout(() => {
        router.replace({ pathname: '/grupos/[id]', params: { id } });
        router.push({ pathname: '/grupos/[id]/invitar', params: { id } });
      }, motion.climax);
    } catch (e) {
      setError(groupErrorMessage(e));
      setBusy(false);
    }
  }

  const other = name.trim() || (kind ? t.groups.new.suggested[kind] : f.choose);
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
              <CircleFace size={size} height={size / 2} side="bottom" label={done ? f.done : f.and} word={other} />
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
        <Screen wide dock={<Button label={f.submit} loading={busy && !done} onPress={() => void submit()} />}>
          <View style={styles.top}>
            <Text variant="label" tone="muted">
              {f.label}
            </Text>
            <Button label={f.later} variant="ghost" style={styles.later} onPress={() => router.dismissTo('/')} />
          </View>
          <Columns lead={circle}>
            <View style={styles.form}>
              <Text variant="display" accessibilityRole="header">
                {f.title}
              </Text>
              <ChipGroup options={kindOptions} value={(kind ?? '') as GroupKind} onChange={choose} disabled={busy} />
              {kind ? (
                <TextField
                  label={f.name}
                  placeholder={t.groups.new.suggested[kind]}
                  value={name}
                  onChangeText={setName}
                  maxLength={60}
                  returnKeyType="done"
                />
              ) : null}
              <Notice message={error} />
              <Button label={f.custom} variant="ghost" onPress={() => router.push('/empezar')} />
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
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  later: { marginRight: -space.xl },
  form: { gap: space.lg },
});
