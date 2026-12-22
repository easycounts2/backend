import type { Ref } from 'react';
import { type HostInstance, StyleSheet, View } from 'react-native';

import { space } from '@/theme';

import { SplitCircle } from './brand';
import { Text } from './ui';

/**
 * Cabecera de un formulario: el título y el círculo, que se va cerrando con lo que ya está
 * bien rellenado. Entero = se puede enviar. `left` es la parte que falta, de 0 a 1.
 */
export const HEAD_CIRCLE = 76;

export function FormHead({
  title,
  body,
  left = 0,
  circleRef,
}: {
  title: string;
  body?: string;
  left?: number;
  /** Para saber desde dónde sale el círculo cuando pasa a la pantalla siguiente. */
  circleRef?: Ref<HostInstance>;
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Text variant="display" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
        <View ref={circleRef} collapsable={false}>
          <SplitCircle size={HEAD_CIRCLE} apart={left} upright />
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
