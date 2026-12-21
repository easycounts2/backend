import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar, Button, ChipGroup, Notice, Screen, TextField } from '@/components/ui';
import { t } from '@/i18n/es';
import { useProfile } from '@/lib/profile';
import { validateName } from '@/lib/validation';
import { space } from '@/theme';

import { CURRENCIES } from '@/features/groups/kinds';

export default function EditProfile() {
  const { profile, avatarUri, update, uploadAvatar, removeAvatar } = useProfile();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [currency, setCurrency] = useState<string>(profile?.default_currency ?? 'EUR');
  const [busy, setBusy] = useState<'save' | 'photo' | null>(null);
  const [notice, setNotice] = useState<{ message: string; tone: 'danger' | 'info' } | null>(null);

  async function save() {
    const invalid = validateName(name);
    if (invalid) return setNotice({ message: invalid, tone: 'danger' });
    setBusy('save');
    setNotice(null);
    try {
      await update({ display_name: name.trim(), default_currency: currency });
      setNotice({ message: t.profile.saved, tone: 'info' });
    } catch {
      setNotice({ message: t.auth.errors.unknown, tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  async function pickPhoto() {
    setNotice(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setNotice({ message: t.profile.photoPermission, tone: 'danger' });
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.6,
    });
    if (result.canceled || !result.assets[0]) return;
    setBusy('photo');
    try {
      await uploadAvatar({ uri: result.assets[0].uri, mimeType: result.assets[0].mimeType });
    } catch {
      setNotice({ message: t.auth.errors.unknown, tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <View style={styles.photo}>
        <Avatar uri={avatarUri} name={name} size={96} />
        <Button label={t.profile.changePhoto} variant="secondary" loading={busy === 'photo'} onPress={pickPhoto} />
        {profile?.avatar_url ? (
          <Button label={t.profile.removePhoto} variant="ghost" onPress={() => void removeAvatar()} />
        ) : null}
      </View>

      <TextField label={t.auth.name} value={name} onChangeText={setName} autoComplete="name" textContentType="name" />

      <ChipGroup
        label={t.profile.currency}
        options={CURRENCIES.map((c) => ({ value: c, label: c }))}
        value={currency}
        onChange={setCurrency}
      />

      <Notice message={notice?.message} tone={notice?.tone} />
      <Button label={t.profile.save} loading={busy === 'save'} onPress={save} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  photo: { alignItems: 'center', gap: space.md },
});
