import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { type HostInstance, StyleSheet, useWindowDimensions, View } from 'react-native';

import { CircleFace, LivingCircle, useCircleSize } from '@/components/brand';
import { Button, ChipGroup, Columns, Notice, Screen, Text, TextField } from '@/components/ui';
import { useLandingCircle } from '@/features/entrance/EntranceProvider';
import { greetingName } from '@/features/entrance/greeting';
import { entranceStore } from '@/features/entrance/store';
import { createGroup, groupErrorMessage } from '@/features/groups/api';
import { kindOptions } from '@/features/groups/kinds';
import type { GroupKind } from '@/features/groups/types';
import { onboardingStore } from '@/features/onboarding/store';
import { t } from '@/i18n';
import { analytics, track } from '@/lib/analytics';
import { TEMPLATE_OF } from '@/lib/analytics/mapping';
import { useAuth } from '@/lib/auth';
import { useProfile } from '@/lib/profile';
import { motion, space } from '@/theme';

/** Abierto del todo al llegar: falta la otra mitad. Se acerca al elegir y se cierra al crear el grupo. */
const OPEN = 1;

/**
 * «Crear mi primer grupo». El círculo de la entrada aterriza aquí: arriba tú, abajo con quién. Una
 * decisión y listo; lo demás (divisa, aprobación previa, reparto) tiene un valor sensato y se cambia luego.
 */
export default function FirstGroup() {
  const { session } = useAuth();
  const { profile } = useProfile();
  const { width, height } = useWindowDimensions();
  // En pantallas bajas se encoge: la pregunta y las opciones tienen que verse sin desplazar.
  const size = Math.min(useCircleSize(440), width >= 1024 ? 440 : Math.max(168, Math.min(320, height * 0.38)));
  const [kind, setKind] = useState<GroupKind | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HostInstance>(null);
  useLandingCircle(box, size, OPEN);
  const f = t.firstGroup;
  const userId = session?.user.id;
  const me = greetingName(profile?.display_name ?? session?.user.user_metadata?.display_name);

  // Haber llegado aquí ya cuenta: no se vuelve a abrir sola.
  useEffect(() => {
    analytics.startTimer('onboarding');
    if (userId) void onboardingStore.markDone(userId);
  }, [userId]);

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
      const film = userId ? await entranceStore.outcome(userId) : 'none';
      track('onboarding_completed', { template, skipped_all: false, duration: analytics.stopTimer('onboarding') });
      analytics
        .isFirst('group_created')
        .then((first) => track('group_created', { template, first, film }))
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
    // Alto fijo: al cerrarse el círculo, lo de debajo no salta.
    <View ref={box} style={{ width: size, height: size * 1.13, alignSelf: 'center' }}>
      <LivingCircle
        size={size}
        open={done ? 0 : kind ? 0.35 : OPEN}
        top={{
          label: me ?? f.you,
          children: (
            <CircleFace size={size} height={size / 2} side="top" label={me ? f.you : undefined} word={me ?? f.you} />
          ),
        }}
        bottom={{
          label: `${f.and} ${other}`,
          children: (
            <CircleFace size={size} height={size / 2} side="bottom" label={done ? f.done : f.and} word={other} />
          ),
        }}
      />
    </View>
  );

  return (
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
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  later: { marginRight: -space.xl },
  form: { gap: space.lg },
});
