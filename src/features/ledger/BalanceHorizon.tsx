import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import type { CurrencyCode } from '@/domain';
import { t } from '@/i18n';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { brand, space, useTheme } from '@/theme';

interface Person {
  id: string;
  name: string;
  net: number;
}

/** Ancho mínimo para que quepan un nombre y un importe. */
const COLUMN = 84;
const MAX_HEIGHT = 128;

/**
 * El círculo partido entre todas las personas: sobre la línea, medias lunas de a quién se le debe;
 * debajo, las de quien debe. El área es el importe, así que arriba y abajo siempre suman lo mismo.
 */
export function BalanceHorizon({ people, currency }: { people: Person[]; currency: CurrencyCode }) {
  const { colors } = useTheme();
  const { hidden } = useDiscreet();
  const money = useMoney();
  const [width, setWidth] = useState(0);
  const up = people.filter((p) => p.net > 0);
  const down = people.filter((p) => p.net < 0);
  // Con los importes ocultos el tamaño también callaría poco: todas iguales.
  const weight = (p: Person) => (hidden ? 1 : Math.sqrt(Math.abs(p.net)));
  const crowd = Math.max(up.length, down.length, 1);
  const column = Math.min(COLUMN, width / crowd - space.sm);

  // Una sola escala para las dos orillas: la mayor en la que todo cabe.
  const fits = (k: number) =>
    [up, down].every(
      (side) =>
        side.reduce((w, p) => w + Math.max(column, weight(p) * k) + space.sm, 0) <= width &&
        side.every((p) => (weight(p) * k) / 2 <= MAX_HEIGHT),
    );
  let lo = 0;
  let hi = 2 * MAX_HEIGHT;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }

  const side = (list: Person[], top: boolean) => (
    <View style={[styles.side, { alignItems: top ? 'flex-end' : 'flex-start' }]}>
      {list.map((p) => {
        const d = weight(p) * lo;
        const text = (
          <View style={[styles.text, { maxWidth: Math.max(column, d) }]}>
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {p.name}
            </Text>
            <Text variant="amount" numberOfLines={1}>
              {money(Math.abs(p.net), currency)}
            </Text>
          </View>
        );
        return (
          <View key={p.id} style={[styles.person, { width: Math.max(column, d) }]}>
            {top ? text : null}
            <View
              style={{
                width: d,
                height: d / 2,
                backgroundColor: top ? colors.symbolTop : brand.alba,
                [top ? 'borderTopLeftRadius' : 'borderBottomLeftRadius']: d / 2,
                [top ? 'borderTopRightRadius' : 'borderBottomRightRadius']: d / 2,
              }}
            />
            {top ? null : text}
          </View>
        );
      })}
    </View>
  );

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.wrap}>
      {width ? (
        <>
          <Text variant="label" style={styles.sideLabel}>
            {t.circle.owedSide}
          </Text>
          {side(up, true)}
          <View style={styles.gap} />
          {side(down, false)}
          {/* Centradas con el círculo: alineadas a la izquierda, «Deben» se leía como el título del apartado siguiente. */}
          <Text variant="label" style={styles.sideLabel}>
            {t.circle.owesSide}
          </Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs, minHeight: 320 },
  side: { flexDirection: 'row', justifyContent: 'center', gap: space.sm },
  person: { alignItems: 'center', gap: space.sm },
  text: { alignItems: 'center' },
  gap: { height: space.xs },
  sideLabel: { textAlign: 'center' },
});
