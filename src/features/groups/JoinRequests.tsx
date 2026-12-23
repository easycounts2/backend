import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, ChipGroup, Notice, Section, Text } from '@/components/ui';
import { t } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { usePoll } from '@/lib/usePoll';
import { space } from '@/theme';

import { decideJoin, groupErrorMessage, listJoinRequests } from './api';
import { roleLabel } from './kinds';
import { activeMembers } from './rules';
import type { Group, JoinRequest } from './types';

const NEW = '__nuevo__';

/** Quién ha pedido entrar. Solo se monta para quien administra; sin peticiones no ocupa nada. */
export function JoinRequests({ group, onChange }: { group: Group; onChange: () => unknown }) {
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);
  const r = t.groups.requests;
  const id = group.id;

  const load = useCallback(async () => {
    try {
      setRequests(await listJoinRequests(id));
    } catch (e) {
      setNotice({ message: groupErrorMessage(e), tone: 'danger' });
    }
  }, [id]);
  useFocusLoad(load);
  // Quien pide entrar suele estar al lado, esperando: la petición aparece sola.
  usePoll(true, async () => setRequests(await listJoinRequests(id)));
  const seen = useRef(0);
  useEffect(() => {
    if (requests.length > seen.current) haptic('paso');
    seen.current = requests.length;
  }, [requests.length]);

  async function decide(req: JoinRequest, accept: boolean, member?: string) {
    setBusy(req.id);
    setNotice(null);
    try {
      await decideJoin(req.id, accept, member);
      setNotice({ message: accept ? r.accepted(req.display_name) : r.rejected, tone: 'info' });
      await Promise.all([load(), onChange()]);
    } catch (e) {
      setNotice({ message: groupErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  if (!requests.length) return notice ? <Notice message={notice.message} tone={notice.tone} /> : null;
  return (
    <Section label={`${r.title} · ${requests.length}`}>
      <View style={styles.list} accessibilityLiveRegion="polite">
        <Notice message={notice?.message} tone={notice?.tone} />
        {requests.map((req) => (
          <Request key={req.id} request={req} group={group} busy={busy === req.id} onDecide={decide} />
        ))}
      </View>
    </Section>
  );
}

function Request({
  request,
  group,
  busy,
  onDecide,
}: {
  request: JoinRequest;
  group: Group;
  busy: boolean;
  onDecide: (r: JoinRequest, accept: boolean, member?: string) => Promise<void>;
}) {
  const [who, setWho] = useState(NEW);
  const r = t.groups.requests;
  // Quien observa no lleva gastos: no puede ser alguien ya apuntado.
  const waiting = request.role === 'observer' ? [] : activeMembers(group).filter((m) => !m.user_id);
  return (
    <View style={styles.request}>
      <Text variant="bodyStrong">{r.wants(request.display_name, roleLabel(request.role))}</Text>
      <Text variant="caption" tone="muted">
        {t.groups.roleHints[request.role]}
      </Text>
      {waiting.length ? (
        <ChipGroup
          label={r.who}
          options={[{ value: NEW, label: r.someone }, ...waiting.map((m) => ({ value: m.id, label: m.display_name }))]}
          value={who}
          onChange={setWho}
          disabled={busy}
        />
      ) : null}
      <View style={styles.actions}>
        <Button
          label={r.accept}
          loading={busy}
          onPress={() => void onDecide(request, true, who === NEW ? undefined : who)}
        />
        <Button label={r.reject} variant="danger" disabled={busy} onPress={() => void onDecide(request, false)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.lg, paddingVertical: space.md },
  request: { gap: space.sm },
  actions: { gap: space.sm },
});
