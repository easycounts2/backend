import { Pressable, StyleSheet, View } from 'react-native';

import { formatDateEs } from '@/features/expenses/rules';
import type { Expense } from '@/features/expenses/types';
import { t } from '@/i18n';
import { radius, space, touchTarget, useTheme } from '@/theme';

import { CategoryIcon } from './CategoryIcon';
import { Text } from './ui';
import { useMoney } from '@/lib/discreet';

interface Props {
  expense: Expense;
  payerName: string;
  needsMe: boolean;
  onPress: () => void;
}

/** Fila de la lista de gastos: icono de categoría, concepto, quién pagó, estado e importe. */
export function ExpenseRow({ expense, payerName, needsMe, onPress }: Props) {
  const money = useMoney();
  const { colors } = useTheme();
  const status =
    expense.status === 'accepted' ? null : needsMe ? t.expenses.list.needsYou : t.expenses.status[expense.status];
  const meta = [t.expenses.list.paidBy(payerName), formatDateEs(expense.spent_at), status].filter(Boolean).join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${expense.description}, ${money(expense.amount_cents, expense.currency)}, ${meta}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
      <View style={[styles.icon, { backgroundColor: needsMe ? colors.accentSoft : colors.primarySoft }]}>
        <CategoryIcon name={expense.category} color={colors.primary} />
      </View>
      <View style={styles.text}>
        <Text variant="bodyStrong" numberOfLines={1} style={expense.status === 'rejected' ? styles.struck : undefined}>
          {expense.description}
        </Text>
        <Text variant="caption" tone={needsMe ? 'primary' : 'muted'} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <Text variant="amount" style={expense.status === 'accepted' ? undefined : { color: colors.textMuted }}>
        {money(expense.amount_cents, expense.currency)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touchTarget + 8 },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  struck: { textDecorationLine: 'line-through' },
});
