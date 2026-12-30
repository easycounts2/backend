import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, ChipChecks, Rule, Text, TextField } from '@/components/ui';
import { centsToInput, formatCents, parseAmount } from '@/domain';
import { t } from '@/i18n';
import { space, touchTarget, useTheme } from '@/theme';

import { itemsTotal, type SplitItem } from './draft';

let made = 0;
export const newItem = (from: Partial<SplitItem> = {}): SplitItem => ({
  key: `cosa-${++made}`,
  name: '',
  amount: '',
  who: null,
  ...from,
});

interface Props {
  items: SplitItem[];
  people: readonly { id: string; name: string }[];
  total: number | null;
  currency: string;
  onChange: (items: SplitItem[]) => void;
  /** Deja como total lo que suman las cosas. No está con otra divisa: ahí el total sale del cambio. */
  onUseSum?: () => void;
  /** El grupo no admite notas: el desglose no viaja y no se promete. */
  noted: boolean;
}

/** Repartir por cosas: qué es, cuánto cuesta y para quién. Lo que no se apunte se reparte entre todos. */
export function ItemsEditor({ items, people, total, currency, onChange, onUseSum, noted }: Props) {
  const { colors } = useTheme();
  const b = t.expenses.form.items;
  const [added, setAdded] = useState<string | null>(null);
  const set = (key: string, patch: Partial<SplitItem>) =>
    onChange(items.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const ids = people.map((p) => p.id);
  const left = total === null ? 0 : total - itemsTotal(items);
  return (
    <View>
      {items.map((x, i) => {
        const cents = parseAmount(x.amount) ?? 0;
        const own = x.who?.filter((id) => ids.includes(id)) ?? [];
        const who = own.length ? own : ids;
        const what = x.name.trim() || b.name(i + 1);
        return (
          <View key={x.key}>
            <View style={styles.item}>
              <View style={styles.line}>
                <View style={styles.flex}>
                  <TextField
                    label={b.name(i + 1)}
                    hideLabel
                    placeholder={b.namePlaceholder}
                    value={x.name}
                    maxLength={60}
                    autoFocus={added === x.key}
                    onChangeText={(name) => set(x.key, { name })}
                  />
                </View>
                <TextField
                  label={b.amount(i + 1)}
                  hideLabel
                  placeholder={centsToInput(0)}
                  value={x.amount}
                  keyboardType="decimal-pad"
                  inputMode="decimal"
                  onChangeText={(amount) => set(x.key, { amount })}
                  style={styles.price}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={b.remove(what)}
                  onPress={() => onChange(items.filter((y) => y.key !== x.key))}
                  style={styles.remove}>
                  <Text variant="heading" style={{ color: colors.textMuted }}>
                    ×
                  </Text>
                </Pressable>
              </View>
              {people.length > 1 ? (
                <ChipChecks
                  label={b.who(what)}
                  options={[{ value: '', label: b.everyone }, ...people.map((p) => ({ value: p.id, label: p.name }))]}
                  values={own.length ? own : ['']}
                  onChange={(next) => {
                    // «Todos» y nombres sueltos se excluyen: manda lo último que se tocó.
                    const names = next.filter(Boolean);
                    const all = (next.includes('') && own.length > 0) || !names.length || names.length === ids.length;
                    set(x.key, { who: all ? null : names });
                  }}
                />
              ) : null}
              {cents > 0 && who.length > 1 ? (
                <Text variant="caption" tone="muted" style={styles.figures}>
                  {b.each(formatCents(cents, currency), who.length)}
                </Text>
              ) : null}
            </View>
            <Rule />
          </View>
        );
      })}
      <Button
        label={b.add}
        variant="ghost"
        onPress={() => {
          const item = newItem();
          setAdded(item.key);
          onChange([...items, item]);
        }}
      />
      {total !== null && left !== 0 && itemsTotal(items) > 0 ? (
        <View style={styles.left}>
          <Text variant="caption" accessibilityLiveRegion="polite">
            {left > 0 ? b.rest(formatCents(left, currency)) : b.over(formatCents(-left, currency))}
          </Text>
          {onUseSum ? (
            <Button label={b.useSum(formatCents(itemsTotal(items), currency))} variant="secondary" onPress={onUseSum} />
          ) : null}
        </View>
      ) : null}
      {noted ? (
        <Text variant="caption" tone="muted">
          {b.noteHint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { gap: space.sm, paddingVertical: space.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1, minWidth: 0 },
  price: { width: 96, textAlign: 'right', paddingHorizontal: space.md },
  remove: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center', marginRight: -12 },
  left: { gap: space.sm, paddingBottom: space.md },
  figures: { fontVariant: ['tabular-nums'] },
});
