import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

import { Text } from './Text';

/** Foto de perfil o, si no hay, la inicial sobre el color de marca. */
export function Avatar({ uri, name, size = 64 }: { uri?: string | null; name: string; size?: number }) {
  const { colors } = useTheme();
  const initial = name.trim().charAt(0).toUpperCase() || '·';
  const shape = { width: size, height: size, borderRadius: size / 2 };
  if (uri) {
    return <Image source={{ uri }} style={shape} contentFit="cover" accessibilityLabel={name} transition={150} />;
  }
  return (
    <View style={[styles.fallback, shape, { backgroundColor: colors.primarySoft }]} accessibilityLabel={name}>
      <Text variant="title" tone="primary" style={{ fontSize: size * 0.42, lineHeight: size * 0.5 }}>
        {initial}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ fallback: { alignItems: 'center', justifyContent: 'center' } });
