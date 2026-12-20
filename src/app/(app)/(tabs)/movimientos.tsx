import { EmptyState } from '@/components/EmptyState';
import { Screen, Text } from '@/components/ui';
import { t } from '@/i18n/es';

/** Movimientos del banco. Se completa en la fase 4 (agregador PSD2, solo lectura). */
export default function Movements() {
  return (
    <Screen>
      <Text variant="title">{t.movements.title}</Text>
      <EmptyState
        title={t.movements.emptyTitle}
        body={t.movements.emptyBody}
        action={{ label: `${t.movements.connect} · ${t.common.comingSoon}`, onPress: () => {}, disabled: true }}
      />
    </Screen>
  );
}
