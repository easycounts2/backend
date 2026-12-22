import { Pressable } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { t } from '@/i18n';
import { space, touchTarget } from '@/theme';

/**
 * Flecha de volver. En web es siempre esta, alineada con el contenido; en iOS y Android solo
 * aparece cuando la pila está vacía, porque ahí manda la del sistema.
 */
export function UpButton({ onPress, color }: { onPress: () => void; color: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.common.back}
      hitSlop={8}
      onPress={onPress}
      style={{ minWidth: touchTarget, minHeight: touchTarget, justifyContent: 'center', paddingLeft: space.lg }}>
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
