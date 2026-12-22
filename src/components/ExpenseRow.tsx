import { Pressable, StyleSheet, View } from 'react-native';

import { formatDateEs } from '@/features/expenses/rules';
import type { Expense } from '@/features/expenses/types';
import { t } from '@/i18n';
import { useMoney } from '@/lib/discreet';
import { fonts, space, useTheme } from '@/theme';

import { Text } from './ui';

interface Props {
  expense: Expense;
  payerName: string;
  /** Si lo pagó quien mira: «Pagaste tú», como en el detalle. */
  paidByMe?: boolean;
  needsMe: boolean;
  /** El bloque ya dice que te toca: la fila cuenta quién pagó. */
  told?: boolean;
  /** Grupo al que pertenece, si la lista mezcla varios. */
  place?: string;
  onPress: () => void;
}

/** Fila del índice de gastos: el día manda, como en una agenda. Lo que espera algo de ti va en negrita: el melocotón es del círculo. */
export function ExpenseRow({ expense, payerName, paidByMe, needsMe, told, place, onPress }: Props) {
  const money = useMoney();
  const { colors } = useTheme();
  const status =
    expense.status === 'accepted' ? null : needsMe ? t.expenses.list.needsYou : t.expenses.status[expense.status];
  const amount = money(expense.amount_cents, expense.currency);
  const who = paidByMe ? t.expenses.list.paidByYou : t.expenses.list.paidBy(payerName);
  const meta = [place, (told ? null : status) ?? who].filter(Boolean).join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[expense.description, amount, who, formatDateEs(expense.spent_at), place, status]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      <Text style={[styles.day, { color: colors.text }]} maxFontSizeMultiplier={1.3}>
        {expense.spent_at.slice(8, 10)}
      </Text>
      <View style={styles.text}>
        <Text variant="bodyStrong" numberOfLines={1} style={expense.status === 'rejected' ? styles.struck : undefined}>
          {expense.description}
        </Text>
        <Text
          variant="caption"
          tone={needsMe && !told ? 'default' : 'muted'}
          numberOfLines={1}
          style={needsMe && !told ? styles.mine : undefined}>
          {meta}
        </Text>
      </View>
      <Text variant="amount" style={expense.status === 'accepted' || needsMe ? undefined : { color: colors.textMuted }}>
        {amount}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 68, paddingVertical: space.sm },
  day: {
    fontFamily: fonts.regular,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -1,
    width: 40,
  },
  text: { flex: 1, gap: 2 },
  mine: { fontFamily: fonts.semibold },
  struck: { textDecorationLine: 'line-through' },
});
