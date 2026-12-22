import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { space } from '@/theme';

/** A partir de aquí la pantalla se reparte en dos: el protagonista a un lado, el detalle al otro. */
export const WIDE = 960;
export const useWide = () => useWindowDimensions().width >= WIDE;

/** Una columna en el móvil; dos en escritorio, con el protagonista quieto a la izquierda. */
export function Columns({ lead, children }: { lead: ReactNode; children: ReactNode }) {
  const wide = useWide();
  return (
    <View style={wide ? styles.wide : styles.stack}>
      <View style={wide ? styles.lead : styles.stack}>{lead}</View>
      <View style={wide ? styles.rest : styles.stack}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xl },
  wide: { flexDirection: 'row', gap: 88, alignItems: 'flex-start' },
  lead: { width: 440, gap: space.xl },
  rest: { flex: 1, gap: space.xxl, paddingTop: space.xs },
});
