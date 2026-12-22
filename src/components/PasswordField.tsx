import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Text, TextField } from '@/components/ui';
import { t } from '@/i18n';
import { space, touchTarget } from '@/theme';

type Props = Omit<React.ComponentProps<typeof TextField>, 'secureTextEntry'>;

/** Campo de contraseña con botón para mostrarla (ayuda a no equivocarse en el móvil). */
export function PasswordField(props: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      {...props}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      style={[{ paddingRight: 96 }, props.style]}
      accessory={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={visible ? t.auth.hidePassword : t.auth.showPassword}
          onPress={() => setVisible((v) => !v)}
          style={styles.toggle}>
          <Text variant="caption" tone="primary">
            {visible ? t.auth.hide : t.auth.show}
          </Text>
        </Pressable>
      }
    />
  );
}

const styles = StyleSheet.create({
  toggle: { minHeight: touchTarget, paddingHorizontal: space.sm, justifyContent: 'center' },
});
