import { router } from 'expo-router';
import { Pressable } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { t } from '@/i18n';
import { touchTarget } from '@/theme';

/** Flecha de volver para cuando la pila está vacía: sube a la pantalla de la que cuelga esta. */
export function UpButton({ to, color }: { to: string; color: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.common.back}
      hitSlop={8}
      onPress={() => router.replace(to as never)}
      style={{ minWidth: touchTarget, minHeight: touchTarget, justifyContent: 'center' }}>
      <Svg width={24} height={24} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
        <Path
          d="M19 12H5M11 6l-6 6 6 6"
          stroke={color}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </Pressable>
  );
}
