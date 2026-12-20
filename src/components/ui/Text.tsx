import { Text as RNText, TextProps } from 'react-native';

import { type as typeScale, TypeVariant, useTheme } from '@/theme';

interface Props extends TextProps {
  variant?: TypeVariant;
  tone?: 'default' | 'muted' | 'primary' | 'danger' | 'onPrimary';
}

export function Text({ variant = 'body', tone = 'default', style, ...rest }: Props) {
  const { colors } = useTheme();
  const color = {
    default: colors.text,
    muted: colors.textMuted,
    primary: colors.primary,
    danger: colors.danger,
    onPrimary: colors.onPrimary,
  }[tone];
  return <RNText {...rest} style={[typeScale[variant], { color }, style]} maxFontSizeMultiplier={1.6} />;
}
