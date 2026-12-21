import { Text as RNText, TextProps } from 'react-native';

import { type as typeScale, TypeVariant, useTheme } from '@/theme';

interface Props extends TextProps {
  variant?: TypeVariant;
  tone?: 'default' | 'muted' | 'primary' | 'danger' | 'onPrimary';
}

/**
 * Letra grande (WCAG 1.4.4): el texto normal crece hasta el 200 % que pide el sistema. Los títulos
 * y cifras grandes ya parten de 28–36 px y se limitan al 150 % para que no partan palabras.
 */
const MAX_SCALE: Partial<Record<TypeVariant, number>> = { display: 1.5, title: 1.5 };

export function Text({ variant = 'body', tone = 'default', style, ...rest }: Props) {
  const { colors } = useTheme();
  const color = {
    default: colors.text,
    muted: colors.textMuted,
    primary: colors.primary,
    danger: colors.danger,
    onPrimary: colors.onPrimary,
  }[tone];
  return (
    <RNText {...rest} style={[typeScale[variant], { color }, style]} maxFontSizeMultiplier={MAX_SCALE[variant] ?? 2} />
  );
}
