import type { Ref } from 'react';
import { type HostInstance, StyleSheet, View } from 'react-native';

import { space } from '@/theme';

import { SplitCircle } from './brand';
import { Text } from './ui';

/**
 * Cabecera de un formulario: el título y el círculo, que se va cerrando con lo que ya está
 * bien rellenado. Entero = se puede enviar. `left` es la parte que falta, de 0 a 1.
 */
export function FormHead({
  title,
  body,
  left = 0,
  circleRef,
  waiting = false,
}: {
  title: string;
  body?: string;
  left?: number;
  /** Para saber dónde está el círculo: el de la película aterriza justo encima. */
  circleRef?: Ref<HostInstance>;
  /** El círculo aún no ha llegado: se le guarda el sitio. */
  waiting?: boolean;
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Text variant="display" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
        <View ref={circleRef} collapsable={false} style={{ opacity: waiting ? 0 : 1 }}>
          <SplitCircle size={76} apart={waiting ? 0 : left} />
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
