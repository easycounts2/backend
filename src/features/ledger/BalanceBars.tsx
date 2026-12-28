import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import type { CurrencyCode } from '@/domain';
import { t } from '@/i18n';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { space, useTheme } from '@/theme';

interface Person {
  id: string;
  name: string;
  net: number;
}

const BAR = 44;

/**
 * Las barras del símbolo, una por persona, a los dos lados de un eje: a la izquierda quien debe y a
 * la derecha a quien se le debe. El largo es el importe, así que los dos lados suman siempre lo
 * mismo: a la vista está el «=». Cada nombre ocupa el lado que su barra deja libre.
 */
export function BalanceBars({ people, currency }: { people: Person[]; currency: CurrencyCode }) {
  const { colors } = useTheme();
  const { hidden } = useDiscreet();
  const money = useMoney();
  const list = people.filter((p) => p.net !== 0).sort((a, b) => b.net - a.net);
  const most = Math.max(1, ...list.map((p) => Math.abs(p.net)));

  return (
    <View style={styles.wrap}>
      <View style={styles.row} aria-hidden importantForAccessibility="no-hide-descendants">
        <Text variant="label" tone="muted" style={[styles.side, styles.right]}>
          {t.circle.owesSide}
        </Text>
        <Text variant="label" tone="muted" style={styles.side}>
          {t.circle.owedSide}
        </Text>
      </View>
      <View style={styles.list}>
        <View style={[styles.axis, { backgroundColor: colors.ring }]} />
        {list.map((p) => {
          const owed = p.net > 0;
          // Con los importes ocultos el largo también hablaría: todas iguales.
          const part = hidden ? 0.6 : Math.abs(p.net) / most;
          const bar = (
            <View style={[styles.side, owed ? styles.start : styles.end]}>
              <View
                style={[
                  owed ? styles.toRight : styles.toLeft,
                  { width: `${part * 100}%`, backgroundColor: owed ? colors.bar : colors.barSoft },
                ]}
              />
            </View>
          );
          const text = (
            <View style={[styles.side, owed ? styles.end : styles.start]}>
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {p.name}
              </Text>
              <Text variant="amount" numberOfLines={1}>
                {money(Math.abs(p.net), currency)}
              </Text>
            </View>
          );
          return (
            <View
              key={p.id}
              style={styles.row}
              accessible
              accessibilityLabel={`${p.name}. ${owed ? t.circle.owedSide : t.circle.owesSide}: ${money(Math.abs(p.net), currency)}`}>
              {owed ? text : bar}
              {owed ? bar : text}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md, paddingVertical: space.md },
  list: { gap: space.sm, paddingVertical: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xl },
  side: { flex: 1, minWidth: 0 },
  start: { alignItems: 'flex-start' },
  end: { alignItems: 'flex-end' },
  right: { textAlign: 'right' },
  // Pegada al eje: la barra tapa la mitad del hueco entre los dos lados.
  toRight: { height: BAR, marginLeft: -space.md, borderTopRightRadius: BAR / 2, borderBottomRightRadius: BAR / 2 },
  toLeft: { height: BAR, marginRight: -space.md, borderTopLeftRadius: BAR / 2, borderBottomLeftRadius: BAR / 2 },
  axis: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: 3, marginLeft: -1.5, borderRadius: 2 },
});
