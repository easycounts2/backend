import { EmptyState } from '@/components/EmptyState';
import { Screen, Text } from '@/components/ui';
import { t } from '@/i18n/es';

/** Actividad: gastos nuevos, aprobaciones y pagos. Fases 3 y 5. */
export default function Activity() {
  return (
    <Screen>
      <Text variant="title">{t.activity.title}</Text>
      <EmptyState title={t.activity.emptyTitle} body={t.activity.emptyBody} />
    </Screen>
  );
}
