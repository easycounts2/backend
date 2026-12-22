import { StyleSheet, View } from 'react-native';

import { chordHeight, CircleFace, FACE_MIN, LivingCircle, shareFraction, useCircleSize } from '@/components/brand';
import type { CurrencyCode } from '@/domain';
import { t } from '@/i18n';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { space } from '@/theme';

/** El mes se va llenando: arriba lo gastado y abajo lo que queda, cada uno con su área exacta. */
export function BudgetCircle({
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
  const size = Math.min(useCircleSize(440), 320);
  const b = t.planning.budgets;
  const left = budgetCents - spentCents;
  const fraction = hidden ? 0.5 : shareFraction(spentCents, budgetCents);
  const top = chordHeight(size, fraction);
  const rest = left >= 0 ? b.left : b.overBy;
  return (
    <View style={styles.circle}>
      <LivingCircle
        size={size}
        fraction={fraction}
        open={0}
        top={{
          label: `${b.spent}: ${b.progress(money(spentCents, currency), money(budgetCents, currency))}`,
          children:
            top >= FACE_MIN ? (
              <CircleFace
                size={size}
                height={top}
                side="top"
                label={b.spent}
                cents={spentCents}
                currency={currency as CurrencyCode}
                // Si abajo no cabe el texto, lo que queda (o lo que sobra) se dice aquí.
                line={size - top < FACE_MIN ? `${rest} ${money(Math.abs(left), currency)}` : undefined}
              />
            ) : null,
        }}
        bottom={{
          label: `${rest}: ${money(Math.abs(left), currency)}`,
          children:
            size - top >= FACE_MIN ? (
              <CircleFace
                size={size}
                height={size - top}
                side="bottom"
                label={rest}
                cents={Math.abs(left)}
                currency={currency as CurrencyCode}
              />
            ) : null,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({ circle: { alignItems: 'center', paddingVertical: space.md } });
