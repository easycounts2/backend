import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Rule, Text } from '@/components/ui';
import { monthHead, whole } from '@/features/home/words';
import { monthOf } from '@/features/planning/rules';
import { t } from '@/i18n';
import { fonts, space, touchTarget, useTheme } from '@/theme';

import { Bars } from './Bars';
import type { MonthSum } from './events';

/** El año en doce filas con la misma escala: se ve qué meses pesan más y cuánto fue tuyo. Cada una abre su mes. */
export function YearRows({
  months,
  today,
  hidden,
  money,
  onMonth,
}: {
  months: readonly MonthSum[];
  today: string;
  hidden: boolean;
  money: (cents: number) => string;
  onMonth: (month: string) => void;
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const most = Math.max(1, ...months.flatMap((m) => [m.mine, m.rest]));
  return (
    <View>
      {months.map((m) => {
        const name = monthHead(m.month, m.month);
        const here = m.month === monthOf(today);
        const total = m.mine + m.rest;
        const amount = total ? whole(money(m.mine)) : '';
        const c = t.calendar;
        return (
          <View key={m.month}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[
                name,
                total ? (m.coming ? c.comingOnly(amount) : c.yours(amount)) : c.weekEmpty,
                m.todo ? c.legend.todo : null,
              ]
                .filter(Boolean)
                .join(', ')}
              onPress={() => onMonth(m.month)}
              style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}>
              <View style={styles.name}>
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={{
                    fontFamily: here ? fonts.bold : fonts.medium,
                    color: here ? colors.primary : total ? colors.text : colors.textMuted,
                    textDecorationLine: here ? 'underline' : 'none',
                  }}>
                  {t.home.monthsShort[Number(m.month.slice(5, 7)) - 1]}
                </Text>
                {m.todo ? <View style={[styles.dot, { backgroundColor: colors.accent }]} /> : null}
              </View>
              <View style={styles.bars} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
                {total && width ? (
                  <Bars
                    part={m.mine / total}
                    coming={m.coming}
                    hidden={hidden}
                    width={width}
                    height={7}
                    scale={Math.max(m.mine, m.rest) / most}
                  />
                ) : null}
              </View>
              <Text variant="amount" tone={m.coming ? 'muted' : 'default'} style={styles.amount}>
                {amount}
              </Text>
            </Pressable>
            <Rule />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: Math.max(46, touchTarget ?? 44) },
  name: { width: 52, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dot: { width: 7, height: 7, borderRadius: 4 },
  bars: { flex: 1 },
  amount: { minWidth: 72, textAlign: 'right' },
  pressed: { opacity: 0.6 },
});
