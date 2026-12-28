import { StyleSheet, View } from 'react-native';

import { BarFace, LivingMark, shareFraction, useMarkSize } from '@/components/brand';
import type { CurrencyCode } from '@/domain';
import { t } from '@/i18n';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { space } from '@/theme';

/** El mes en dos barras: arriba lo gastado y abajo lo que queda, con su proporción exacta. */
export function BudgetMark({
  spentCents,
  budgetCents,
  currency,
}: {
  spentCents: number;
  budgetCents: number;
  currency: string;
}) {
  const money = useMoney();
  const { hidden } = useDiscreet();
  const size = Math.min(useMarkSize(440), 340);
  const b = t.planning.budgets;
  const left = budgetCents - spentCents;
  const rest = left >= 0 ? b.left : b.overBy;
  return (
    <View style={styles.mark}>
      <LivingMark
        size={size}
        // Pasado el presupuesto no queda nada: la barra de abajo se vacía y dice cuánto sobra.
        fraction={hidden ? 0.5 : shareFraction(spentCents, budgetCents)}
        open={0}
        top={{
          label: `${b.spent}: ${b.progress(money(spentCents, currency), money(budgetCents, currency))}`,
          children: <BarFace label={b.spent} cents={spentCents} currency={currency as CurrencyCode} />,
        }}
        bottom={{
          label: `${rest}: ${money(Math.abs(left), currency)}`,
          children: <BarFace label={rest} cents={Math.abs(left)} currency={currency as CurrencyCode} />,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({ mark: { alignItems: 'center', paddingVertical: space.md } });
