import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useCaptcha } from '@/components/captcha';
import { AgeCheck } from '@/components/AgeCheck';
import { LegalLine } from '@/components/LegalLine';
import { Button, ChipGroup, Logo, Notice, Screen, Spinner, Text, TextField } from '@/components/ui';
import { InvitationCard } from '@/features/groups/InvitationCard';
import { groupErrorMessage, joinWithInvitation, previewInvitation, requestToJoin } from '@/features/groups/api';
import { extractInviteToken, pendingInvite } from '@/features/groups/invites';
import type { InvitationPreview } from '@/features/groups/types';
import { t } from '@/i18n';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { signInAsGuest } from '@/lib/guest';
import { AGE_PENDING } from '@/lib/legal';
import { usePoll } from '@/lib/usePoll';
import { motion, space } from '@/theme';

const NEW = '__nuevo__';
/** Cuánto le falta a la otra barra: al llegar, con el nombre escrito y esperando el sí. */
const NEAR = { away: 1, named: 0.35, asked: 0.35, inside: 0 } as const;
/** Fallos seguidos antes de decir que no hay conexión. */
const OFFLINE_AFTER = 2;

/** Para proponer «eres Bruno» a quien escribe «bruno »: lo confirma la persona, nunca se da por hecho. */
const plain = (s: string) => s.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Enlace de invitación: https://…/unirse/<token> o easycounts://unirse/<token>.
 * Una pantalla, un campo, la edad y un botón: quien no tiene cuenta entra con su nombre y la crea después si
 * quiere. Con aprobación, espera aquí y entra solo en cuanto le dicen que sí.
 */
export default function Join() {
  const captcha = useCaptcha();
  const params = useLocalSearchParams<{ token: string }>();
  const token = extractInviteToken(params.token);
  const { session, isGuest, loading: authLoading } = useAuth();
  const signedIn = Boolean(session);
  const withAccount = signedIn && !isGuest;
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(token ? null : t.join.invalid);
  const [claim, setClaim] = useState<string>(NEW);
  const [joining, setJoining] = useState(false);
  const [entered, setEntered] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [adult, setAdult] = useState(false);
  const [ageMissing, setAgeMissing] = useState(false);
  /** No se pudo comprobar (sin red): se ofrece reintentar, no se da la invitación por mala. */
  const [unread, setUnread] = useState(false);
  const [again, setAgain] = useState(0);
  const [failures, setFailures] = useState(0);
  // Mientras se entra, la sesión cambia: lo que se está haciendo manda sobre lo que se vuelva a leer.
  const working = useRef(false);

  useEffect(() => {
    if (!token || authLoading || working.current) return;
    let active = true;
    previewInvitation(token)
      .then((p) => {
        if (!active || working.current) return;
        setPreview(p);
        if (!p) setError(t.join.invalid);
      })
      .catch((e) => {
        if (!active) return;
        setUnread(true);
        setError(groupErrorMessage(e));
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [token, signedIn, authLoading, again]);

  function retry() {
    setUnread(false);
    setError(null);
    setLoading(true);
    setAgain((n) => n + 1);
  }

  // Las barras se alinean, se lee «Ya estás dentro» y se abre el grupo.
  const inside = Boolean(entered);
  useEffect(() => {
    if (!entered) return;
    const timer = setTimeout(
      () => router.replace({ pathname: '/grupos/[id]', params: { id: entered } }),
      motion.climax,
    );
    return () => clearTimeout(timer);
  }, [entered]);

  const waiting = preview?.request_status === 'pending' && !preview.already_member && !inside;
  usePoll(waiting, async () => {
    if (!token) return;
    try {
      const p = await previewInvitation(token);
      setFailures(0);
      if (!p) return;
      setPreview(p);
      if (p.already_member) {
        track('invite_accepted');
        setEntered(p.group_id);
      }
    } catch {
      setFailures((n) => n + 1);
    }
  });

  async function join() {
    if (!token || !preview) return;
    const who = name.trim();
    // Lo que falte se dice todo a la vez, no de uno en uno.
    const noName = !withAccount && claim === NEW && !who;
    const noAge = !signedIn && !adult;
    setNameError(noName ? t.join.askNameRequired : null);
    setAgeMissing(noAge);
    if (noName || noAge) return;
    setError(null);
    setJoining(true);
    working.current = true;
    try {
      let now = preview;
      if (!signedIn) {
        // Si algo se corta a medias, la invitación no se pierde.
        await pendingInvite.save(token);
        await signInAsGuest(who, captcha.take());
      }
      if (now.needs_approval) {
        // Con aprobación no se entra: se pide y decide quien administra.
        const status = await requestToJoin(token, withAccount ? undefined : who);
        await pendingInvite.clear();
        if (status === 'accepted') return setEntered(now.group_id);
        return setPreview({ ...now, request_status: status });
      }
      if (!withAccount && !now.unclaimed.length) {
        // A quién se puede reclamar solo se enseña con sesión: si ya le habían apuntado, se le pregunta.
        now = (await previewInvitation(token)) ?? now;
        if (now.unclaimed.length) {
          setPreview(now);
          return setClaim(now.unclaimed.find((m) => plain(m.display_name) === plain(who))?.id ?? NEW);
        }
      }
      const groupId = await joinWithInvitation(token, claim === NEW ? null : claim, who || undefined);
      await pendingInvite.clear();
      track('invite_accepted');
      setEntered(groupId);
    } catch (e) {
      if ((e as { code?: string } | null)?.code === AGE_PENDING) {
        // Tiene sesión pero no ha dicho su edad: se pregunta al entrar, y la invitación espera guardada.
        await pendingInvite.save(token);
        return router.replace('/');
      }
      setError(groupErrorMessage(e));
    } finally {
      working.current = false;
      setJoining(false);
    }
  }

  async function signIn() {
    if (token) await pendingInvite.save(token);
    router.push('/acceso');
  }

  const valid = preview?.status === 'valida';
  const canJoin = Boolean(
    preview && valid && !waiting && !inside && !preview.already_member && preview.request_status !== 'rejected',
  );
  const claimed = preview?.unclaimed.find((m) => m.id === claim)?.display_name;
  const label = preview?.needs_approval ? t.join.ask : t.join.submit;

  /** Con este enlace ya no hay nada que hacer aquí: se dice cómo seguir y hay salida. */
  const dead =
    !unread &&
    !inside &&
    !waiting &&
    !preview?.already_member &&
    (!token || (!loading && (!preview || !valid || preview.request_status === 'rejected')));

  const near =
    inside || preview?.already_member ? 'inside' : waiting ? 'asked' : claimed || name.trim() ? 'named' : 'away';

  return (
    <Screen
      dock={
        canJoin ? (
          <View style={styles.dock}>
            {/* Junto al botón y siempre a la vista: más abajo quedaba tapada en un móvil normal. */}
            {signedIn ? null : <AgeCheck checked={adult} onChange={setAdult} missing={ageMissing} />}
            <Button
              label={label}
              loading={joining}
              disabled={!signedIn && !captcha.ready}
              onPress={() => void join()}
            />
          </View>
        ) : preview?.already_member && !inside ? (
          <Button
            label={t.join.open}
            onPress={() => router.replace({ pathname: '/grupos/[id]', params: { id: preview.group_id } })}
          />
        ) : null
      }>
      {loading && token ? (
        <View style={styles.loading}>
          <Spinner accessibilityLabel={t.join.loading} />
          <Text tone="muted">{t.join.loading}</Text>
        </View>
      ) : null}

      {preview ? (
        <InvitationCard
          invitation={preview}
          guest={claimed ?? name}
          open={NEAR[near]}
          title={
            inside ? t.join.inside : preview.already_member ? t.join.alreadyMember : waiting ? t.join.asked : undefined
          }
          body={
            inside
              ? t.join.insideBody(preview.group_name)
              : preview.already_member
                ? preview.group_name
                : waiting
                  ? t.join.pending(preview.invited_by)
                  : undefined
          }
        />
      ) : !loading || !token ? (
        <View style={styles.loading}>
          <Logo size={64} />
        </View>
      ) : null}

      <Notice
        message={
          error ??
          (waiting && failures >= OFFLINE_AFTER
            ? t.join.offline
            : preview?.request_status === 'rejected' && !preview.already_member
              ? t.join.rejected
              : preview && !valid && !preview.already_member && !waiting
                ? t.join.status[preview.status]
                : null)
        }
      />

      {unread && !loading ? <Button label={t.common.retry} variant="secondary" onPress={retry} /> : null}
      {dead ? (
        <View style={styles.form}>
          <Text tone="muted">{t.join.askAgain}</Text>
          {signedIn ? (
            <Button label={t.join.goGroups} onPress={() => router.replace('/')} />
          ) : (
            <>
              <Button label={t.demo.open} onPress={() => router.replace('/demo')} />
              <Button label={t.join.goHome} variant="ghost" onPress={() => router.replace('/bienvenida')} />
            </>
          )}
        </View>
      ) : null}

      {canJoin && preview ? (
        <View style={styles.form}>
          {preview.unclaimed.length ? (
            <View style={styles.who}>
              <ChipGroup
                label={t.join.whoAreYou}
                options={[
                  ...preview.unclaimed.map((m) => ({ value: m.id, label: m.display_name })),
                  { value: NEW, label: t.join.notInList },
                ]}
                value={claim}
                onChange={setClaim}
              />
              <Text variant="caption" tone="muted">
                {t.join.whoAreYouHint}
              </Text>
            </View>
          ) : null}
          {!withAccount && claim === NEW ? (
            <TextField
              label={t.join.askName}
              hint={t.guest.joinHint}
              value={name}
              onChangeText={setName}
              maxLength={60}
              autoComplete="name"
              textContentType="name"
              autoCapitalize="words"
              returnKeyType="go"
              onSubmitEditing={() => void join()}
              error={nameError}
            />
          ) : null}
          {!signedIn ? (
            <>
              {captcha.node}
              <LegalLine action={label} />
              <Button label={t.join.signIn} variant="ghost" onPress={() => void signIn()} />
            </>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { alignItems: 'center', gap: space.md, paddingVertical: space.xxl },
  dock: { gap: space.sm },
  form: { gap: space.lg },
  who: { gap: space.sm },
});
