import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/components/CategoryIcon';
import { Text, useWide } from '@/components/ui';
import { t } from '@/i18n';
import { radius, space, touchTarget, useTheme } from '@/theme';

import { CATEGORY_IDS, categoryLabel } from './categories';

interface Props {
  value: string | null;
  /** La que se propone por el concepto: va la primera y pregunta. */
  hint: { category: string; why: string } | null;
  onChange: (category: string | null) => void;
}

/** Categoría en un toque. En el móvil la fila se desliza; con ratón, se abre entera. */
export function CategoryChips({ value, hint, onChange }: Props) {
  const { colors } = useTheme();
  const wide = useWide();
  const [all, setAll] = useState(false);
  // La propuesta, o la que ya traía el gasto, delante. Al elegir, nada cambia de sitio.
  const [first] = useState(value);
  const front = hint?.category ?? first;
  const ids: string[] = front ? [front, ...CATEGORY_IDS.filter((c) => c !== front)] : [...CATEGORY_IDS];
  const short = wide && !all;
  const seen = short ? ids.filter((c, i) => i < 4 || c === value) : ids;
  const chips = seen.map((c) => {
    const on = value === c;
    const asks = hint?.category === c && !value;
    return (
      <Pressable
        key={c}
        accessibilityRole="radio"
        accessibilityState={{ checked: on, selected: on }}
        aria-checked={on}
        accessibilityLabel={categoryLabel(c)}
        accessibilityHint={asks ? hint.why : undefined}
        onPress={() => onChange(on ? null : c)}
        style={[
          styles.chip,
          {
            borderColor: on || asks ? colors.primary : colors.border,
            borderStyle: asks ? 'dashed' : 'solid',
            backgroundColor: on ? colors.primarySoft : colors.surface,
          },
        ]}>
        <CategoryIcon name={c} size={20} color={on || asks ? colors.primary : colors.textMuted} />
        <Text variant="bodyStrong" tone={on || asks ? 'primary' : 'default'}>
          {asks ? `¿${categoryLabel(c)}?` : categoryLabel(c)}
        </Text>
      </Pressable>
    );
  });
  if (wide)
    return (
      <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={t.expenses.form.category}>
        {chips}
        {short ? (
          <Pressable accessibilityRole="button" onPress={() => setAll(true)} style={styles.more}>
            <Text variant="bodyStrong" tone="primary">
              {t.expenses.form.allCategories}
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t.expenses.form.category}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={styles.bleed}
        contentContainerStyle={styles.slide}>
        {chips}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  bleed: { marginHorizontal: -space.xl },
  slide: { gap: space.sm, paddingHorizontal: space.xl },
  chip: {
    minHeight: touchTarget,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  more: { minHeight: touchTarget, justifyContent: 'center', paddingHorizontal: space.md },
});
