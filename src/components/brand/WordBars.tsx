import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { space, useTheme } from '@/theme';

export interface WordSide {
  label: string;
  word: string;
  line?: string | null;
}

/**
 * Las dos barras del logo cuando lo que se cuenta son palabras y no importes. La izquierda es lo que ya es; la
 * derecha, en cielo si espera algo y solo contorno si no hay nada. Finas y sin relleno detrás: no son botones.
 */
export function WordBars({
  top,
  bottom,
  open,
  outline,
}: {
  top: WordSide;
  bottom: WordSide;
  open: boolean;
  outline?: string;
}) {
  const { colors } = useTheme();
  const second = outline
    ? { borderWidth: 1.5, borderColor: colors.textMuted, borderStyle: 'dashed' as const }
    : { backgroundColor: open ? colors.barSoft : colors.bar };
  return (
    <View style={styles.wrap}>
      <Side {...top} bar={{ backgroundColor: colors.bar }} />
      <Side
        {...(outline ? { label: bottom.label === outline ? '' : bottom.label, word: outline } : bottom)}
        bar={second}
      />
    </View>
  );
}

function Side({ label, word, line, bar }: WordSide & { bar: object }) {
  return (
    <View accessible accessibilityLabel={[label, word, line].filter(Boolean).join(': ')} style={styles.side}>
      <View style={[styles.bar, bar]} />
      {label ? (
        <Text variant="caption" tone="muted">
          {label}
        </Text>
      ) : null}
      <Text variant="heading">{word}</Text>
      {line ? <Text variant="caption">{line}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: space.lg, paddingVertical: space.sm },
  side: { flex: 1, gap: 2 },
  bar: { height: 10, borderRadius: 5, marginBottom: space.sm },
});
