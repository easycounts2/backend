import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { t } from '@/i18n';
import { space, useTheme } from '@/theme';

import { Bars } from './Bars';

/** Cómo se lee cada día. Las barras hablan igual que el logo; aquí se dice con palabras. */
export function Legend({ todo = true }: { todo?: boolean }) {
  const { colors } = useTheme();
  const l = t.calendar.legend;
  return (
    <View style={styles.legend}>
      <View style={styles.key}>
        <Bars part={0.6} coming={false} hidden={false} width={18} />
        <View>
          <Text variant="caption" tone="muted">
            {l.mine}
          </Text>
          <Text variant="caption" tone="muted">
            {l.rest}
          </Text>
        </View>
      </View>
      <View style={styles.key}>
        <Bars part={0.6} coming hidden={false} width={18} />
        <Text variant="caption" tone="muted">
          {l.coming}
        </Text>
      </View>
      {todo ? (
        <View style={styles.key}>
          <View style={[styles.dot, { backgroundColor: colors.accent }]} />
          <Text variant="caption" tone="muted">
            {l.todo}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.xl, rowGap: space.sm },
  key: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
