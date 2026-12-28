import * as Linking from 'expo-linking';
import { router, Stack } from 'expo-router';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { FormHead } from '@/components/FormHead';
import { Button, ListRow, Notice, Rule, Screen, ScreenSkeleton, Text, TextField } from '@/components/ui';
import { type BankErrorCode, bankErrorCode, goToBank, type Institution, listInstitutions } from '@/features/bank/live';
import { t } from '@/i18n';

/** Sin tildes ni mayúsculas: «cajamar» encuentra «Cajamar». */
const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Banco de verdad, paso 1: elegirlo. El permiso se da en su web y se vuelve a `vuelta`. */
export default function ChooseBank() {
  const l = t.movements.live;
  const [banks, setBanks] = useState<Institution[] | null>(null);
  const [query, setQuery] = useState('');
  const [going, setGoing] = useState<string | null>(null);
  const [error, setError] = useState<BankErrorCode | null>(null);

  const load = useCallback(
    () =>
      listInstitutions()
        .then(setBanks)
        .catch((e) => setError(bankErrorCode(e))),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function choose(id: string) {
    if (going) return;
    setGoing(id);
    setError(null);
    try {
      const url = await goToBank(id);
      if (!url) return; // en la web, la página ya está cambiando
      const { estado, codigo, fallo } = Linking.parse(url).queryParams ?? {};
      router.replace({
        pathname: '/movimientos/vuelta',
        params: JSON.parse(JSON.stringify({ estado, codigo, fallo })) as Record<string, string>,
      });
    } catch (e) {
      setError(bankErrorCode(e));
      setGoing(null);
    }
  }

  const found = (banks ?? []).filter((b) => plain(b.nombre).includes(plain(query.trim())));
  return (
    <Screen title={l.title}>
      <Stack.Screen options={{ title: l.title }} />
      <FormHead title={l.title} body={l.body} left={1} />
      <Notice message={error ? l.errors[error] : null} />
      {banks ? (
        <>
          <TextField label={l.search} value={query} onChangeText={setQuery} autoCorrect={false} />
          {found.length ? (
            <View>
              {found.map((b) => (
                <Fragment key={b.id}>
                  <Rule />
                  <ListRow icon="banco" label={b.nombre} disabled={!!going} onPress={() => void choose(b.id)} />
                </Fragment>
              ))}
              <Rule />
            </View>
          ) : (
            <Text tone="muted">{l.none}</Text>
          )}
        </>
      ) : error ? (
        <Button
          label={l.retry}
          variant="secondary"
          onPress={() => {
            setError(null);
            void load();
          }}
        />
      ) : (
        <ScreenSkeleton />
      )}
      <Text variant="caption" tone="muted">
        {l.noPasswords}
      </Text>
    </Screen>
  );
}
