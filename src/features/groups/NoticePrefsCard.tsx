import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { Button, Card, ListRow, Notice, Text } from '@/components/ui';
import { t } from '@/i18n/es';
import { space } from '@/theme';

import { groupErrorMessage } from './api';
import { getNoticePrefs, NOTICE_KINDS, type NoticePrefs, saveNoticePrefs, toggleKind } from './notices';

/** Mis avisos en un grupo: silenciarlo entero o por tipo. Solo los veo yo. */
export function NoticePrefsCard({ groupId, memberId }: { groupId: string; memberId: string }) {
  const [saved, setSaved] = useState<NoticePrefs | null>(null);
  const [draft, setDraft] = useState<NoticePrefs | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      getNoticePrefs(memberId)
        .then((p) => {
          if (!alive) return;
          setSaved(p);
          setDraft(null);
        })
        .catch((e) => alive && setNotice({ message: groupErrorMessage(e), tone: 'danger' }));
      return () => {
        alive = false;
      };
    }, [memberId]),
  );

  const n = t.groups.notices;
  if (!saved) {
    return (
      <Card style={styles.card}>
        <Text variant="bodyStrong">{n.title}</Text>
        {notice ? <Notice tone={notice.tone} message={notice.message} /> : <ActivityIndicator />}
      </Card>
    );
  }

  const prefs = draft ?? saved;
  const dirty = JSON.stringify(prefs) !== JSON.stringify(saved);

  async function save() {
    setBusy(true);
    setNotice(null);
    try {
      await saveNoticePrefs(groupId, prefs);
      setSaved(prefs);
      setDraft(null);
      setNotice({ message: n.saved, tone: 'info' });
    } catch (e) {
      setNotice({ message: groupErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.card}>
      <Text variant="bodyStrong">{n.title}</Text>
      <Text variant="caption" tone="muted">
        {n.hint}
      </Text>
      {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
      <ListRow label={n.muteGroup} value={prefs.muted} onValueChange={(muted) => setDraft({ ...prefs, muted })} />
      {NOTICE_KINDS.map((k) => (
        <ListRow
          key={k}
          label={n.kinds[k]}
          value={!prefs.muted && !prefs.mutedKinds.includes(k)}
          disabled={prefs.muted}
          onValueChange={(on) => setDraft(toggleKind(prefs, k, on))}
        />
      ))}
      <Text variant="caption" tone="muted">
        {n.notYet}
      </Text>
      <Button label={n.save} variant="secondary" loading={busy} disabled={!dirty} onPress={() => void save()} />
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: space.md } });
