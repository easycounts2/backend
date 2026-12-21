import { ActivityIndicator, type ActivityIndicatorProps } from 'react-native';

import { useTheme } from '@/theme';

/** Indicador de carga con el color de marca (el de serie es azul en web y Android). */
export function Spinner({ color, ...rest }: ActivityIndicatorProps) {
  const { colors } = useTheme();
  return <ActivityIndicator color={color ?? colors.primary} {...rest} />;
}
