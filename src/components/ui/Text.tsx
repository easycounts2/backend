import { Text as RNText, TextProps } from 'react-native';

import { type as typeScale, TypeVariant, useTheme } from '@/theme';

interface Props extends TextProps {
  variant?: TypeVariant;
  tone?: 'default' | 'muted' | 'primary' | 'danger' | 'onPrimary';
}

/**
 * Letra grande (WCAG 1.4.4): el texto normal crece hasta el 200 % que pide el sistema. Los títulos
 * y cifras grandes ya parten de 32–40 px y se limitan al 150 % para que no partan palabras. `hero` (56 px) ya es
 * más de tres veces el texto normal y no crece.
 */
const MAX_SCALE: Partial<Record<TypeVariant, number>> = { hero: 1, display: 1.5, title: 1.5 };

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
    <RNText
      {...rest}
      style={[typeScale[variant], { color }, style]}
      maxFontSizeMultiplier={rest.maxFontSizeMultiplier ?? MAX_SCALE[variant] ?? 2}
    />
  );
}
