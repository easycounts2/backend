import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { Button, Section, Text } from '@/components/ui';
import { t } from '@/i18n';
import { secureStorage } from '@/lib/secureStorage';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { space } from '@/theme';

import { useReportChannel } from './api';
import { noticeUrl } from './rules';

const key = (memberId: string) => `easycounts.aviso.${memberId}`;

/**
 * A quien se apunta sin cuenta hay que decírselo. easycounts no avisa por su cuenta: escribe el mensaje y lo manda quien
 * quiera, por donde quiera. «Ya lo sabe» y «No es seguro» dejan la misma marca, solo en este dispositivo: nadie que lo abra
 * puede saber cuál se tocó.
 */
export function TellThem({ memberId, name: given }: { memberId: string; name: string }) {
  // «La otra persona» es el nombre que pone la app al llevar las cuentas a solas: no es de nadie.
  const name = given === t.safety.solo.other ? null : given;
  const w = t.withoutAccount.tell;
  const channel = useReportChannel();
  const [hidden, setHidden] = useState(true);
  const [copied, setCopied] = useState(false);
  const load = useCallback(async () => {
    setHidden((await secureStorage.getItem(key(memberId)).catch(() => null)) === '1');
  }, [memberId]);
  useFocusLoad(load);
  if (!channel?.open || hidden) return null;

  const message = w.message(name, noticeUrl());
  async function share() {
    if (Platform.OS === 'web' && !('share' in globalThis.navigator)) {
      await Clipboard.setStringAsync(message);
      setCopied(true);
      return;
    }
    await Share.share({ message }).catch(() => undefined);
  }
  function settle() {
    setHidden(true);
    secureStorage.setItem(key(memberId), '1').catch(() => undefined);
  }

  return (
    <Section label={w.title(name)} inset>
      <Text>{w.body}</Text>
      <View style={styles.quote}>
        <Text variant="caption" tone="muted" selectable>
          {message}
        </Text>
      </View>
      <Button label={copied ? w.copied : w.share} onPress={() => void share()} />
      <View style={styles.row}>
        <Button label={w.knows} variant="secondary" style={styles.flex} onPress={settle} />
        <Button
          label={w.unsafe}
          variant="secondary"
          style={styles.flex}
          onPress={() => {
            settle();
            router.push('/seguridad');
          }}
        />
      </View>
      <Text variant="caption" tone="muted">
        {w.notStored}
      </Text>
    </Section>
  );
}

const styles = StyleSheet.create({
  quote: { paddingVertical: space.xs },
  row: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
});
