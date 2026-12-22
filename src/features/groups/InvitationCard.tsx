import { StyleSheet } from 'react-native';

import { Card, Text } from '@/components/ui';
import { t } from '@/i18n';
import { space } from '@/theme';

import { roleLabel } from './kinds';
import type { InvitationPreview } from './types';

type Props = {
  invitation: Pick<
    InvitationPreview,
    'group_name' | 'group_kind' | 'currency' | 'role' | 'invited_by' | 'members' | 'needs_approval'
  >;
};

/** Lo que ve quien abre un enlace. La misma pieza sirve de vista previa para quien invita. */
export function InvitationCard({ invitation: i }: Props) {
  return (
    <Card style={styles.card}>
      <Text tone="muted" style={styles.center}>
        {t.join.by(i.invited_by)}
      </Text>
      <Text variant="display" style={styles.center}>
        {i.group_name}
      </Text>
      <Text tone="muted" style={styles.center}>
        {[t.groups.kinds[i.group_kind], i.currency, t.join.members(i.members)].join(' · ')}
      </Text>
      <Text variant="bodyStrong" style={styles.center}>
        {t.join.as(roleLabel(i.role))}
      </Text>
      <Text variant="caption" tone="muted" style={styles.center}>
        {t.groups.roleHints[i.role]}
      </Text>
      {i.needs_approval ? (
        <Text variant="caption" tone="muted" style={styles.center}>
          {t.join.needsApproval(i.invited_by)}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm, alignItems: 'center' },
  center: { textAlign: 'center' },
});
