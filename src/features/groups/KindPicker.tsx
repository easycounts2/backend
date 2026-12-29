import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, ChipGroup } from '@/components/ui';
import { t } from '@/i18n';
import { space } from '@/theme';

import { firstOptions, kindOptions, MORE_KINDS } from './kinds';
import type { GroupKind } from './types';

/** Tipo de grupo: los cinco de entrada y, tras «Más opciones», el resto. Si ya es uno de esos, se ven todos. */
export function KindPicker({ value, onChange }: { value: GroupKind; onChange: (kind: GroupKind) => void }) {
  const [more, setMore] = useState(false);
  const all = more || MORE_KINDS.includes(value);
  return (
    <View>
      <ChipGroup
        label={t.groups.new.kind}
        options={all ? kindOptions : firstOptions}
        value={value}
        onChange={(k) => {
          // Una vez abiertos, no se vuelven a esconder al elegir otro.
          setMore(all);
          onChange(k);
        }}
      />
      {all ? null : (
        <Button label={t.firstGroup.more} variant="ghost" style={styles.more} onPress={() => setMore(true)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ more: { alignSelf: 'flex-start', marginLeft: -space.xl } });
