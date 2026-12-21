import { StyleSheet, View } from 'react-native';

import { space } from '@/theme';

import { AnimatedLogo, Button, Text } from './ui';

interface Props {
  title: string;
  body: string;
  action?: { label: string; onPress: () => void; disabled?: boolean };
}

export function EmptyState({ title, body, action }: Props) {
  return (
    <View style={styles.wrap}>
      <AnimatedLogo size={48} />
      <Text variant="heading" style={styles.center}>
        {title}
      </Text>
      <Text tone="muted" style={styles.center}>
        {body}
      </Text>
      {action ? (
        <Button label={action.label} onPress={action.onPress} disabled={action.disabled} style={styles.btn} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, paddingVertical: space.xxxl },
  center: { textAlign: 'center', maxWidth: 340 },
  btn: { alignSelf: 'stretch', marginTop: space.sm },
});
