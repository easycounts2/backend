import { ComponentRef, ReactNode, Ref, useState } from 'react';
import { Platform, StyleSheet, TextInput, TextInputProps, type TextStyle, View } from 'react-native';

import { radius, space, type, useTheme } from '@/theme';

import { Text } from './Text';

interface Props extends TextInputProps {
  label: string;
  error?: string | null;
  hint?: string;
  /** Oculta la etiqueta visible (se mantiene para lectores de pantalla). */
  hideLabel?: boolean;
  /** Guarda sitio para el aviso: al aparecer no empuja lo de debajo. */
  reserve?: boolean;
  /** Botón dentro de la caja, a la derecha. */
  accessory?: ReactNode;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

export function TextField({ label, error, hint, hideLabel, reserve, accessory, style, ref, ...rest }: Props) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;

  return (
    <View style={styles.wrap}>
      {hideLabel ? null : (
        <Text variant="caption" tone="muted" style={styles.label}>
          {label}
        </Text>
      )}
      <View>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={colors.textMuted}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={[
            styles.input,
            noOutline,
            type.body,
            { color: colors.text, backgroundColor: colors.surface, borderColor },
            style,
          ]}
          {...rest}
        />
        {accessory ? <View style={styles.accessory}>{accessory}</View> : null}
      </View>
      {error ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : reserve ? (
        <Text variant="caption" aria-hidden importantForAccessibility="no">
          {' '}
        </Text>
      ) : null}
    </View>
  );
}

// En web el foco ya lo dice el borde: sin el recuadro negro del navegador por encima.
const noOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  label: { marginLeft: space.xs },
  accessory: { position: 'absolute', right: space.sm, top: 0, bottom: 0, justifyContent: 'center' },
  input: { minHeight: 52, borderWidth: 1.5, borderRadius: radius.field, paddingHorizontal: space.lg },
});
