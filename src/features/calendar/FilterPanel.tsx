import { StyleSheet, View } from 'react-native';

import { Button, ChipChecks, Text } from '@/components/ui';
import { t } from '@/i18n';
import { radius, space, useTheme } from '@/theme';

import type { Filters, Kind } from './events';

/** Los filtros, en su sitio y sin tapar el calendario: cada toque ya cambia lo de abajo. */
export function FilterPanel({
  places,
  kinds,
  value,
  onChange,
  found,
  onClose,
}: {
  places: readonly { value: string; label: string }[];
  kinds: readonly Kind[];
  value: Filters;
  onChange: (f: Filters) => void;
  /** Cuántas cosas quedan a la vista: se sabe sin cerrar los filtros. */
  found: number;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const c = t.calendar;
  const any = value.groups.length + value.kinds.length > 0;
  return (
    <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {places.length > 1 ? (
        <View style={styles.part}>
          <Text variant="label" tone="muted">
            {c.where}
          </Text>
          <ChipChecks
            label={c.where}
            options={places}
            values={value.groups}
            onChange={(groups) => onChange({ ...value, groups })}
          />
        </View>
      ) : null}
      <View style={styles.part}>
        <Text variant="label" tone="muted">
          {c.what}
        </Text>
        <ChipChecks
          label={c.what}
          options={kinds.map((k) => ({ value: k, label: c.kinds[k] }))}
          values={value.kinds}
          onChange={(k) => onChange({ ...value, kinds: k })}
        />
      </View>
      <View style={styles.part}>
        <Button label={c.filterClose(found)} onPress={onClose} />
        {any ? <Button label={c.clear} variant="ghost" onPress={() => onChange({ groups: [], kinds: [] })} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.panel, padding: space.lg, gap: space.xl },
  part: { gap: space.md },
});
