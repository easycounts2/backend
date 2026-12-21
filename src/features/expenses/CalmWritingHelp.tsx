import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { Notice, Text } from '@/components/ui';
import { t } from '@/i18n';
import { radius, space, touchTarget, useTheme } from '@/theme';

import { applyStarter, checkTone, type CalmMode } from './calmWriting';

/** Frases de arranque y aviso de tono bajo un campo de texto. Todo opcional y local. */
export function CalmWritingHelp({
  mode,
  value,
  onChange,
}: {
  mode: CalmMode;
  value: string;
  onChange: (v: string) => void;
}) {
  const { colors } = useTheme();
  const c = t.expenses.detail.calm;
  const tone = checkTone(value);
  return (
    <>
      <Text variant="label" tone="muted">
        {c.title}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {c.starters[mode].map((s) => (
          <Pressable
            key={s}
            accessibilityRole="button"
            accessibilityLabel={s}
            onPress={() => onChange(applyStarter(value, s))}
            style={({ pressed }) => [
              styles.chip,
              { borderColor: colors.border, backgroundColor: colors.surface, opacity: pressed ? 0.7 : 1 },
            ]}>
            <Text variant="caption">{s}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {tone ? <Notice tone="info" message={tone.words.length ? c.toneWords(tone.words.join(', ')) : c.tone} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.sm },
  chip: {
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
});
