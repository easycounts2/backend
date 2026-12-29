import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { t } from '@/i18n';
import { touchTarget, useTheme } from '@/theme';

const ICON = 26;

/** El engranaje de «Perfil». El dibujo acaba en el margen de la pantalla; el área para el dedo es mayor. */
export function SettingsButton() {
  const { colors } = useTheme();
  const p = { stroke: colors.text, strokeWidth: 1.6, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.settings.title}
      onPress={() => router.navigate('/ajustes')}
      style={({ pressed }) => [styles.target, pressed ? styles.pressed : null]}>
      <Svg width={ICON} height={ICON} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
        <Path
          d="M10.34 5.10L10.58 2.51L13.42 2.51L13.66 5.10L15.71 5.95L17.71 4.28L19.72 6.29L18.05 8.29L18.90 10.34L21.49 10.58L21.49 13.42L18.90 13.66L18.05 15.71L19.72 17.71L17.71 19.72L15.71 18.05L13.66 18.90L13.42 21.49L10.58 21.49L10.34 18.90L8.29 18.05L6.29 19.72L4.28 17.71L5.95 15.71L5.10 13.66L2.51 13.42L2.51 10.58L5.10 10.34L5.95 8.29L4.28 6.29L6.29 4.28L8.29 5.95Z"
          {...p}
        />
        <Circle cx={12} cy={12} r={2.9} {...p} />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    width: touchTarget,
    height: touchTarget,
    marginRight: (ICON - touchTarget) / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
});
