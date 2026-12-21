import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { QrCode } from '@/components/QrCode';
import { Button, Card, ChipGroup, ListRow, Notice, Screen, Text } from '@/components/ui';
import {
  createInvitation,
  getGroup,
  groupErrorMessage,
  listInvitations,
  revokeInvitation,
} from '@/features/groups/api';
import { buildInviteUrl, whatsappUrl } from '@/features/groups/invites';
import { roleLabel, shortDate } from '@/features/groups/kinds';
import { invitableRoles, isInvitationActive, myMember } from '@/features/groups/rules';
import type { Group, Invitation, MemberRole } from '@/features/groups/types';
import { t } from '@/i18n';
import { track } from '@/lib/analytics';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme';

export default function Invite() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const [group, setGroup] = useState<Group | null>(null);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [role, setRole] = useState<MemberRole>('member');
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  const load = useCallback(async () => {
    try {
      const [g, inv] = await Promise.all([getGroup(id), listInvitations(id)]);
      setGroup(g);
      setInvitations(inv.filter((i) => isInvitationActive(i)));
    } catch (e) {
      setNotice({ message: groupErrorMessage(e), tone: 'danger' });
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const mine = group ? myMember(group, session?.user.id)?.role : null;
  const roles = invitableRoles(mine);
  const message = link && group ? t.groups.invite.message(group.name, link) : '';

  async function create() {
    setBusy(true);
    setNotice(null);
    try {
      const inv = await createInvitation(id, role);
      setLink(buildInviteUrl(inv.token));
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
    await Share.share(Platform.OS === 'ios' ? { message, url: link } : { message });
    track('invite_shared', { channel: 'system', role });
  }

  async function copy() {
    if (!link) return;
    await Clipboard.setStringAsync(link);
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

  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">
        {t.groups.invite.title}
      </Text>
      {group ? <Text tone="muted">{group.name}</Text> : null}
      <Text>{t.groups.invite.body}</Text>

      {roles.length > 1 ? (
        <>
          <ChipGroup
            label={t.groups.invite.as}
            options={roles.map((r) => ({ value: r, label: roleLabel(r) }))}
            value={role}
            onChange={(r) => {
              setRole(r);
              setLink(null);
            }}
          />
          <Text variant="caption" tone="muted">
            {t.groups.roleHints[role]}
          </Text>
        </>
      ) : null}

      <Notice message={notice?.message} tone={notice?.tone} />

      {link ? (
        <Card style={styles.linkCard}>
          <QrCode value={link} label={t.groups.invite.qrLabel} />
          <Text variant="caption" tone="muted" style={styles.center}>
            {t.groups.invite.qrHint}
          </Text>
          <Text selectable style={styles.center}>
            {link}
          </Text>
          <View style={styles.actions}>
            <Button label={t.groups.invite.whatsapp} onPress={() => void Linking.openURL(whatsappUrl(message))} />
            <Button label={t.groups.invite.share} variant="secondary" onPress={() => void share()} />
            <Button label={t.groups.invite.copy} variant="ghost" onPress={() => void copy()} />
          </View>
        </Card>
      ) : (
        <Button label={t.groups.invite.create} loading={busy} disabled={!roles.length} onPress={create} />
      )}

      {invitations.length ? (
        <>
          <Text variant="label" tone="muted">
            {t.groups.invite.active}
          </Text>
          <Card>
            {invitations.map((inv) => (
              <View key={inv.id} style={styles.invRow}>
                <View style={styles.flex}>
                  <ListRow
                    label={roleLabel(inv.role)}
                    hint={t.groups.invite.expires(shortDate(inv.expires_at), inv.uses, inv.max_uses)}
                  />
                </View>
                <Button label={t.groups.invite.revoke} variant="danger" onPress={() => void revoke(inv)} />
              </View>
            ))}
            <Text variant="caption" tone="muted">
              {t.groups.invite.onlyOnce}
            </Text>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  linkCard: { alignItems: 'center', gap: space.md },
  center: { textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: space.sm },
  invRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
});
