import { EmptyState } from '@/components/EmptyState';
import { Screen, Text } from '@/components/ui';
import { t } from '@/i18n/es';

/** Grupos. Se completa en la fase 2 (crear grupo, invitar por enlace/QR, roles). */
export default function Groups() {
  return (
    <Screen>
      <Text variant="title">{t.groups.title}</Text>
      <EmptyState
        title={t.groups.emptyTitle}
        body={t.groups.emptyBody}
        action={{ label: `${t.groups.create} · ${t.common.comingSoon}`, onPress: () => {}, disabled: true }}
      />
    </Screen>
  );
}
