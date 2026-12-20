import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text, TextField } from '@/components/ui';
import { t } from '@/i18n/es';
import { space } from '@/theme';

type Props = Omit<React.ComponentProps<typeof TextField>, 'secureTextEntry'>;

/** Campo de contraseña con botón para mostrarla (ayuda a no equivocarse en el móvil). */
export function PasswordField(props: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <View>
      <TextField
        {...props}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        style={[{ paddingRight: 96 }, props.style]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={visible ? t.auth.hidePassword : t.auth.showPassword}
        onPress={() => setVisible((v) => !v)}
        hitSlop={8}
        style={styles.toggle}>
        <Text variant="caption" tone="primary">
          {visible ? t.auth.hide : t.auth.show}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({ toggle: { position: 'absolute', right: space.lg, top: 34 } });
