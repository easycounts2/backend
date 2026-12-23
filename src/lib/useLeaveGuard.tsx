import { usePreventRemove } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { t } from '@/i18n';
import { space } from '@/theme';

import { onDropGuards } from './leaving';

/**
 * Pregunta antes de salir de un formulario con cambios. `ask` ocupa el sitio de la acción fija: está
 * siempre a la vista y no tapa lo escrito. `leave` sale sin preguntar (después de guardar).
 */
export function useLeaveGuard(dirty: boolean) {
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [done, setDone] = useState(false);
  const allow = usePreventRemove(dirty && !done, ({ repeat }) => setPending(() => repeat));
  const drop = useEffectEvent(allow);
  useEffect(() => onDropGuards(() => drop()), []);
  const leave = (go: () => void) => {
    setDone(true);
    allow();
    go();
  };
  const l = t.common.leave;
  const ask = pending ? (
    <View style={styles.ask} accessibilityLiveRegion="assertive">
      <Text variant="bodyStrong" style={styles.center}>
        {l.question}
      </Text>
      <Button label={l.stay} onPress={() => setPending(null)} />
      <Button label={l.go} variant="danger" onPress={() => leave(pending)} />
    </View>
  ) : null;
  return { ask, leave };
}

const styles = StyleSheet.create({ ask: { gap: space.sm }, center: { textAlign: 'center' } });
