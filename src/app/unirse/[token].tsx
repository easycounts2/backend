import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Button, Card, ChipGroup, Logo, Notice, Screen, Spinner, Text } from '@/components/ui';
import { groupErrorMessage, joinWithInvitation, previewInvitation } from '@/features/groups/api';
import { buildAppInviteUrl, extractInviteToken, pendingInvite } from '@/features/groups/invites';
import { roleLabel } from '@/features/groups/kinds';
import type { InvitationPreview } from '@/features/groups/types';
import { t } from '@/i18n';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { isBackendConfigured } from '@/lib/env';
import { signInAsGuest } from '@/lib/guest';
import { space } from '@/theme';
import { useCaptcha } from '@/components/captcha';

const NEW = '__nuevo__';

/**
 * Enlace de invitación: https://…/unirse/<token> o easycounts://unirse/<token>.
 * Funciona con y sin sesión: sin sesión enseña el grupo y guarda el enlace para
 * retomarlo al terminar de registrarse o de iniciar sesión.
 */
export default function Join() {
  const captcha = useCaptcha();
  const params = useLocalSearchParams<{ token: string }>();
  const token = extractInviteToken(params.token);
  const { session, loading: authLoading } = useAuth();
  const signedIn = Boolean(session);
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(token ? null : t.join.invalid);
  const [claim, setClaim] = useState<string>(NEW);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!token || authLoading) return;
    let active = true;
    previewInvitation(token)
      .then((p) => {
        if (!active) return;
        setPreview(p);
        if (!p) setError(t.join.invalid);
      })
      .catch((e) => active && setError(groupErrorMessage(e)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [token, signedIn, authLoading]);

  async function join() {
    if (!token) return;
    setJoining(true);
    setError(null);
    try {
      const groupId = await joinWithInvitation(token, claim === NEW ? null : claim);
      await pendingInvite.clear();
      track('invite_accepted');
      router.replace({ pathname: '/grupos/[id]', params: { id: groupId } });
    } catch (e) {
      setError(groupErrorMessage(e));
      setJoining(false);
    }
  }

  // Cuenta diferida (4.2): primero ve y aprueba; la cuenta, después y si quiere.
  async function joinAsGuest() {
    if (!token) return;
    setJoining(true);
    setError(null);
    try {
      await pendingInvite.save(token);
      await signInAsGuest(captcha.take());
    } catch (e) {
      setError(groupErrorMessage(e));
      setJoining(false);
    }
  }

  async function goToAuth(path: '/registro' | '/acceso') {
    if (token) await pendingInvite.save(token);
    router.push(path);
  }

  const valid = preview?.status === 'valida';

  return (
    <Screen>
      <View style={styles.header}>
        <Logo size={44} />
        <Text variant="display" accessibilityRole="header" style={styles.center}>
          {t.join.title}
        </Text>
      </View>

      {loading && token ? (
        <View style={styles.header}>
          <Spinner accessibilityLabel={t.join.loading} />
          <Text tone="muted">{t.join.loading}</Text>
        </View>
      ) : null}

      {preview ? (
        <Card style={styles.card}>
          <Text tone="muted" style={styles.center}>
            {t.join.by(preview.invited_by)}
          </Text>
          <Text variant="display" style={styles.center}>
            {preview.group_name}
          </Text>
          <Text tone="muted" style={styles.center}>
            {[t.groups.kinds[preview.group_kind], preview.currency, t.join.members(preview.members)].join(' · ')}
          </Text>
          <Text variant="caption" tone="muted" style={styles.center}>
            {t.join.as(roleLabel(preview.role))}
          </Text>
        </Card>
      ) : null}

      <Notice
        message={error ?? (preview && !valid && !preview.already_member ? t.join.status[preview.status] : null)}
      />

      {preview?.already_member ? (
        <>
          <Notice tone="info" message={t.join.alreadyMember} />
          <Button
            label={t.join.open}
            onPress={() => router.replace({ pathname: '/grupos/[id]', params: { id: preview.group_id } })}
          />
        </>
      ) : preview && valid && signedIn ? (
        <>
          {preview.unclaimed.length ? (
            <>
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
            </>
          ) : null}
          <Button label={t.join.submit} loading={joining} onPress={join} />
        </>
      ) : preview && valid ? (
        <>
          {isBackendConfigured ? (
            <>
              {captcha.node}
              <Button
                label={t.guest.join}
                loading={joining}
                disabled={!captcha.ready}
                onPress={() => void joinAsGuest()}
              />
              <Text variant="caption" tone="muted" style={styles.center}>
                {t.guest.joinHint}
              </Text>
            </>
          ) : null}
          <Button label={t.join.signUp} variant="secondary" onPress={() => void goToAuth('/registro')} />
          <Button label={t.join.signIn} variant="ghost" onPress={() => void goToAuth('/acceso')} />
          {Platform.OS === 'web' && token ? (
            <Button
              label={t.join.openInApp}
              variant="ghost"
              onPress={() => void Linking.openURL(buildAppInviteUrl(token))}
            />
          ) : null}
        </>
      ) : null}

      {!loading || !token ? <Button label={t.common.back} variant="ghost" onPress={() => router.replace('/')} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: space.md },
  center: { textAlign: 'center' },
  card: { gap: space.sm, alignItems: 'center' },
});
