import type { Ref } from 'react';
import { type HostInstance, StyleSheet, View } from 'react-native';

import { space } from '@/theme';

import { Mark } from './brand';
import { Text } from './ui';

/**
 * Cabecera de un formulario: el título y el símbolo, cuyas barras se alinean con lo que ya está
 * bien rellenado. A ras = se puede enviar. `left` es la parte que falta, de 0 a 1.
 */
export const HEAD_MARK = 76;

export function FormHead({
  title,
  body,
  left = 0,
  circleRef,
}: {
  title: string;
  body?: string;
  left?: number;
  /** Para saber desde dónde sale el símbolo cuando pasa a la pantalla siguiente. */
  circleRef?: Ref<HostInstance>;
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Text variant="display" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
        <View ref={circleRef} collapsable={false}>
          <Mark size={HEAD_MARK} apart={left} />
        </View>
      </View>
      {body ? <Text tone="muted">{body}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  flex: { flex: 1 },
});
