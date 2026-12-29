import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { isoDate } from '@/features/expenses/rules';
import { monthOf } from '@/features/planning/rules';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useMoney } from '@/lib/discreet';
import { radius, space, useTheme } from '@/theme';

import { headline } from './MonthPanel';
import { currenciesOf, monthView } from './rules';
import { usePersonal } from './usePersonal';

/** En «Yo»: lo que te queda este mes, y la entrada a tus finanzas. Sin datos o sin red, solo la entrada. */
export function MoneyDoor() {
  const { session } = useAuth();
  const { colors } = useTheme();
  const money = useMoney();
  const { data, slices, waiting, partial } = usePersonal();
  const today = isoDate();
  const month = monthOf(today);
  const p = t.personal;
  const ready = data && !waiting && !partial;
  const view = ready
    ? monthView(data, slices, {
        userId: session?.user.id ?? null,
        month,
        today,
        currency: currenciesOf(data, slices)[0],
      })
    : null;
  const head = view && !view.empty ? headline(view, month, today, money) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${p.yours}. ${head ?? p.doorHint}. ${p.open}`}
      onPress={() => router.push('/finanzas' as never)}
      style={({ pressed }) => [styles.box, { backgroundColor: colors.primarySoft, opacity: pressed ? 0.7 : 1 }]}>
      <Text variant="label" tone="muted">
        {p.yours}
      </Text>
      <Text variant="title">{head ?? p.doorTitle}</Text>
      {head ? null : <Text tone="muted">{p.doorHint}</Text>}
      <View style={styles.foot}>
        <Text variant="bodyStrong" tone="primary">
          {p.open}
        </Text>
        <Text variant="bodyStrong" tone="primary" aria-hidden>
          ›
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.card, padding: space.xl, gap: space.sm },
  foot: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: space.sm },
});
