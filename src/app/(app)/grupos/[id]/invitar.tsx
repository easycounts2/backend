import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { QrCode } from '@/components/QrCode';
import { RadioList } from '@/components/RadioList';
import { Button, ChipGroup, ListRow, Notice, Screen, Section, Text } from '@/components/ui';
import {
  createInvitation,
  getGroup,
  groupErrorMessage,
  listInvitations,
  revokeInvitation,
} from '@/features/groups/api';
import { InvitationCard } from '@/features/groups/InvitationCard';
import { JoinRequests } from '@/features/groups/JoinRequests';
import { buildInviteUrl, whatsappUrl } from '@/features/groups/invites';
import { roleLabel, shortDate } from '@/features/groups/kinds';
import { activeMembers, invitableRoles, isAdminRole, isInvitationActive, myMember } from '@/features/groups/rules';
import type { Group, Invitation, MemberRole } from '@/features/groups/types';
import { SafetyAsk } from '@/features/safety/SafetyAsk';
import { useStartSolo } from '@/features/safety/useStartSolo';
import { t } from '@/i18n';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { usePoll } from '@/lib/usePoll';

/** Caducidades que se ofrecen, en días. El servidor admite de 1 a 30. */
const DAYS = [1, 7, 30] as const;

/**
 * Invitar. Lo normal es un toque: los valores por defecto son prudentes y se leen en una línea.
 * Quien quiera cambiarlos los abre. Arriba, siempre, lo que verá la otra persona.
 */
export default function Invite() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const [group, setGroup] = useState<Group | null>(null);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [role, setRole] = useState<MemberRole>('member');
  const [days, setDays] = useState<(typeof DAYS)[number]>(7);
  /** null = lo que recomienda el tipo de grupo. */
  const [approval, setApproval] = useState<boolean | null>(null);
  const [options, setOptions] = useState(false);
  const [link, setLink] = useState<{ url: string; until: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  /** Quien acaba de entrar mientras esta pantalla estaba abierta. */
  const [arrived, setArrived] = useState<string | null>(null);
  const known = useRef<Set<string> | null>(null);

  const receive = useCallback((g: Group | null) => {
    setGroup(g);
    if (!g) return;
    const inside = activeMembers(g).filter((m) => m.user_id);
    const before = known.current;
    known.current = new Set(inside.map((m) => m.user_id!));
    const fresh = before && inside.find((m) => !before.has(m.user_id!));
    if (fresh) setArrived(fresh.display_name);
  }, []);

  const load = useCallback(async () => {
    try {
      const [g, inv] = await Promise.all([getGroup(id), listInvitations(id)]);
      receive(g);
      setInvitations(inv.filter((i) => isInvitationActive(i)));
      setFailed(null);
    } catch (e) {
      setFailed(groupErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [id, receive]);

  useFocusLoad(load);
  // Con el código delante, la otra persona entra sola y aquí se ve al momento.
  usePoll(Boolean(link) && !arrived, async () => receive(await getGroup(id)));

  const me = group ? myMember(group, session?.user.id) : null;
  const mine = me?.role;
  const roles = invitableRoles(mine);
  const approve = approval ?? group?.kind === 'coparentalidad';
  const v = t.groups.invite;
  const solo = useStartSolo();
  /** El otro progenitor aún no está dentro: es el momento de preguntar si es seguro. */
  const first = group?.kind === 'coparentalidad' && activeMembers(group).filter((m) => m.user_id).length < 2;
  const message = link && group ? v.message(group.name, link.url) : '';

  async function create() {
    setBusy(true);
    setNotice(null);
    try {
      const inv = await createInvitation(id, role, { days, needsApproval: approve });
      setLink({ url: buildInviteUrl(inv.token), until: inv.expires_at });
      setOptions(false);
      await load();
    } catch (e) {
      setNotice({ message: groupErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (!link) return;
    // En web, el menú de compartir no siempre existe: se copia.
    if (Platform.OS === 'web' && !('share' in globalThis.navigator)) return copy();
    await Share.share(Platform.OS === 'ios' ? { message, url: link.url } : { message });
    track('invite_shared', { channel: 'system', role });
  }

  async function copy() {
    if (!link) return;
    await Clipboard.setStringAsync(link.url);
    track('invite_shared', { channel: 'link', role });
    setNotice({ message: t.groups.invite.copied, tone: 'info' });
  }

  async function revoke(inv: Invitation) {
    try {
      await revokeInvitation(inv.id);
      setNotice({ message: t.groups.invite.revoked, tone: 'info' });
      await load();
    } catch (e) {
      setNotice({ message: groupErrorMessage(e), tone: 'danger' });
    }
  }

  if (!group) {
    const retry = () => {
      setLoading(true);
      void load();
    };
    return <LoadState loading={loading} error={failed} onRetry={retry} backTo={`/grupos/${id}`} />;
  }

  if (arrived) {
    return (
      <Screen
        dock={
          <Button
            label={v.openGroup}
            onPress={() => router.dismissTo({ pathname: '/grupos/[id]', params: { id: group.id } })}
          />
        }>
        <InvitationCard
          invitation={{ ...seen(group), role, invited_by: me?.display_name ?? '', needs_approval: false }}
          top={t.groups.you}
          guest={arrived}
          open={0}
          title={v.arrived(arrived)}
          body={v.arrivedBody(group.name)}
        />
        <Button
          label={v.inviteMore}
          variant="ghost"
          onPress={() => {
            setArrived(null);
            setLink(null);
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen
      title={v.title}
      dock={
        link ? (
          <Button label={v.share} onPress={() => void share()} />
        ) : (
          <Button label={v.create} loading={busy} disabled={!roles.length} onPress={create} />
        )
      }>
      <Text variant="display" accessibilityRole="header">
        {v.title}
      </Text>
      <Notice message={notice?.message ?? failed} tone={notice?.tone ?? 'danger'} />
      {group && isAdminRole(mine) ? <JoinRequests group={group} onChange={load} /> : null}

      {first && !link ? <SafetyAsk /> : null}

      {/* Con el enlace hecho, lo importante es el código: la vista previa ya cumplió. */}
      {group && !link ? (
        <View style={styles.preview}>
          <Text variant="label" tone="muted">
            {v.preview}
          </Text>
          <InvitationCard
            preview
            invitation={{ ...seen(group), role, invited_by: me?.display_name ?? '', needs_approval: approve }}
          />
        </View>
      ) : null}

      {link ? (
        <View style={styles.linkCard}>
          <Text style={styles.center}>{v.ready(shortDate(link.until))}</Text>
          <QrCode value={link.url} size={272} label={v.qrLabel} />
          <Text variant="caption" tone="muted" style={styles.center}>
            {v.qrHint} {v.waiting}
          </Text>
          {/* Una línea: el enlace real no tiene por dónde partirse y se salía de la pantalla. */}
          <Text selectable numberOfLines={1} ellipsizeMode="middle" style={styles.url}>
            {link.url.replace(/^https?:\/\//, '')}
          </Text>
          <View style={styles.actions}>
            <Button label={v.whatsapp} variant="secondary" onPress={() => void Linking.openURL(whatsappUrl(message))} />
            <Button label={v.copy} variant="secondary" onPress={() => void copy()} />
            <Button label={v.another} variant="ghost" onPress={() => setLink(null)} />
          </View>
        </View>
      ) : !options ? (
        <View>
          <Text style={styles.center}>{v.summary(roleLabel(role), v.day(days), approve)}</Text>
          <Button label={v.change} variant="ghost" onPress={() => setOptions(true)} />
          {first && group && activeMembers(group).length < 2 ? (
            <View>
              <Button
                label={t.safety.solo.action}
                variant="ghost"
                loading={solo.busy}
                onPress={() => void solo.start(group.id)}
              />
              <Text variant="caption" tone="muted" style={styles.center}>
                {t.safety.solo.hint}
              </Text>
              <Notice message={solo.error} />
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.options}>
          <RadioList
            label={v.as}
            options={roles.map((r) => ({ value: r, label: roleLabel(r), hint: t.groups.roleHints[r] }))}
            value={role}
            onChange={setRole}
          />
          <ChipGroup
            label={v.days}
            options={DAYS.map((d) => ({ value: String(d), label: v.day(d) }))}
            value={String(days)}
            onChange={(d) => setDays(Number(d) as (typeof DAYS)[number])}
          />
          <ListRow
            label={v.approve}
            hint={approve ? v.approveOn : v.approveOff}
            value={approve}
            onValueChange={setApproval}
          />
        </View>
      )}

      {invitations.length ? (
        <Section label={t.groups.invite.active}>
          {invitations.map((inv) => (
            <View key={inv.id} style={styles.invRow}>
              <View style={styles.flex}>
                <ListRow
                  label={roleLabel(inv.role)}
                  hint={v.expires(shortDate(inv.expires_at), inv.uses, inv.max_uses, inv.needs_approval)}
                />
              </View>
              <Button
                label={v.revoke}
                accessibilityLabel={`${v.revoke}: ${roleLabel(inv.role)}, ${shortDate(inv.expires_at)}`}
                variant="danger"
                onPress={() => void revoke(inv)}
              />
            </View>
          ))}
          <Text variant="caption" tone="muted">
            {t.groups.invite.onlyOnce}
          </Text>
        </Section>
      ) : null}
    </Screen>
  );
}

/** Lo que se ve de un grupo desde fuera. */
const seen = (g: Group) => ({ group_name: g.name, group_kind: g.kind, members: activeMembers(g).length });

const styles = StyleSheet.create({
  preview: { gap: space.sm },
  options: { gap: space.lg },
  linkCard: { alignItems: 'center', gap: space.md },
  center: { textAlign: 'center' },
  url: { textAlign: 'center', alignSelf: 'stretch' },
  actions: { alignSelf: 'stretch', gap: space.sm },
  invRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
});
