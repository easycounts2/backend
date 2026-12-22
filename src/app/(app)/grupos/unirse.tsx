import { router } from 'expo-router';
import { useState } from 'react';

import { Button, Screen, Text, TextField } from '@/components/ui';
import { extractInviteToken } from '@/features/groups/invites';
import { t } from '@/i18n';

/** Para quien recibe el enlace por otro lado (email, otro móvil) y lo pega a mano. */
export default function PasteInvite() {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const token = extractInviteToken(value);
    if (!token) return setError(t.join.invalid);
    router.replace({ pathname: '/unirse/[token]', params: { token } });
  }

  return (
    <Screen title={t.join.pasteTitle}>
      <Text variant="display" accessibilityRole="header">
        {t.join.pasteTitle}
      </Text>
      <TextField
        label={t.join.pasteLabel}
        value={value}
        onChangeText={(v) => {
          setValue(v);
          setError(null);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        error={error}
        onSubmitEditing={submit}
      />
      <Button label={t.join.pasteSubmit} disabled={!value.trim()} onPress={submit} />
    </Screen>
  );
}
