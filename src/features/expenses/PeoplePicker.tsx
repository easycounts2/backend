import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Text, useWide } from '@/components/ui';
import { space, touchTarget, useTheme } from '@/theme';

interface Props {
  label: string;
  /** Lo que se lee al lado de la etiqueta: «3 de 4». */
  count?: string;
  action?: { label: string; onPress: () => void };
  people: readonly { id: string; name: string; initial: string }[];
  chosen: readonly string[];
  /** Una sola persona, o las que hagan falta. */
  one?: boolean;
  onPress: (id: string) => void;
}

const FACE = 48;

/** Elegir personas tocando su cara: llena, dentro; hueca, fuera. Con muchas, la fila se desliza. */
export function PeoplePicker({ label, count, action, people, chosen, one = false, onPress }: Props) {
  const { colors } = useTheme();
  const wide = useWide();
  const faces = people.map((p) => {
    const on = chosen.includes(p.id);
    return (
      <Pressable
        key={p.id}
        accessibilityRole={one ? 'radio' : 'checkbox'}
        accessibilityState={one ? { checked: on, selected: on } : { checked: on }}
        aria-checked={on}
        accessibilityLabel={p.name}
        onPress={() => onPress(p.id)}
        style={({ pressed }) => [styles.person, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
        <View
          style={[
            styles.face,
            {
              backgroundColor: on ? colors.primary : colors.surface,
              borderColor: on ? colors.primary : colors.textMuted,
              borderStyle: on ? 'solid' : 'dashed',
            },
          ]}>
          <Text variant="heading" style={{ color: on ? colors.onPrimary : colors.textMuted }}>
            {p.initial}
          </Text>
        </View>
        <Text variant="caption" tone={on ? 'default' : 'muted'} numberOfLines={1} style={styles.name}>
          {p.name}
        </Text>
      </Pressable>
    );
  });
  return (
    <View>
      <View style={styles.head}>
        <Text variant="bodyStrong">{label}</Text>
        {count ? (
          <Text variant="caption" tone="muted" style={styles.count}>
            {count}
          </Text>
        ) : null}
        <View style={styles.flex} />
        {action ? (
          <Pressable accessibilityRole="button" onPress={action.onPress} style={styles.action}>
            <Text variant="caption" tone="primary" style={styles.link}>
              {action.label}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <View role={one ? 'radiogroup' : 'group'} accessibilityLabel={label}>
        {wide || people.length < 5 ? (
          <View style={styles.wrap}>{faces}</View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={styles.bleed}
            contentContainerStyle={styles.slide}>
            {faces}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touchTarget },
  count: { fontVariant: ['tabular-nums'] },
  flex: { flex: 1 },
  action: { minHeight: touchTarget, justifyContent: 'center', paddingLeft: space.md },
  link: { textDecorationLine: 'underline' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.sm, rowGap: space.md, marginLeft: -space.sm },
  // La fila llega a los dos bordes: la cara cortada dice que hay más.
  bleed: { marginHorizontal: -space.xl },
  slide: { gap: space.sm, paddingHorizontal: space.lg },
  person: { width: 64, alignItems: 'center', gap: space.xs },
  face: {
    width: FACE,
    height: FACE,
    borderRadius: FACE / 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { textAlign: 'center', width: '100%' },
});
