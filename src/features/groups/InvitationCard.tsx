import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Text } from '@/components/ui';
import { BarFace, LivingMark, useMarkSize } from '@/components/brand';
import { t } from '@/i18n';
import { space } from '@/theme';

import { roleLabel } from './kinds';
import type { InvitationPreview } from './types';

type Props = {
  invitation: Pick<
    InvitationPreview,
    'group_name' | 'group_kind' | 'role' | 'invited_by' | 'members' | 'needs_approval'
  >;
  /** Para quien invita, la barra de arriba es «Tú». */
  top?: string;
  /** Cómo se llama quien entra. Vacío mientras no lo haya escrito. */
  guest?: string;
  /** 1 = acaba de llegar; más cerca de 0, más cerca de estar dentro; 0 = dentro. */
  open?: number;
  /** Qué ocurre ahora mismo, en lugar de la invitación. */
  title?: string;
  body?: string;
  /** Es la vista previa de quien invita: su pantalla ya tiene titular. */
  preview?: boolean;
};

/** El símbolo cede sitio en pantallas bajas: el campo, lo legal y el botón se ven sin desplazar. */
const SIZE = 236;
const SHARE = 0.29;

/**
 * Lo que ve quien abre un enlace: la barra de arriba es quien invita y la de abajo lleva su nombre.
 * Al entrar, las dos quedan a ras. La misma pieza sirve de vista previa para quien invita.
 */
export function InvitationCard({ invitation: i, top, guest, open = 1, title, body, preview }: Props) {
  const size = Math.min(useMarkSize(), SIZE, useWindowDimensions().height * SHARE);
  const who = guest?.trim() || t.join.you;
  return (
    <View style={styles.card}>
      <View>
        <LivingMark
          size={size}
          open={open}
          top={{
            label: top ?? t.join.half(i.invited_by),
            children: <BarFace label={top ? undefined : t.join.invites} word={top ?? i.invited_by} />,
          }}
          bottom={{
            label: who,
            children: <BarFace label={t.join.and} word={who} />,
          }}
        />
      </View>
      <View style={styles.text} accessibilityLiveRegion="polite">
        <Text
          variant={preview ? 'title' : 'display'}
          accessibilityRole={preview ? undefined : 'header'}
          style={styles.center}>
          {title ?? t.join.invite(i.group_name)}
        </Text>
        <Text tone="muted" style={styles.center}>
          {body ??
            [
              t.groups.kinds[i.group_kind],
              t.join.members(i.members),
              i.role === 'member' ? null : t.join.as(roleLabel(i.role)),
            ]
              .filter(Boolean)
              .join(' · ')}
        </Text>
        {/* Qué puede hacer cada rol se dice cuando no es el normal. */}
        {!body && i.role !== 'member' ? (
          <Text variant="caption" tone="muted" style={styles.center}>
            {t.groups.roleHints[i.role]}
          </Text>
        ) : null}
        {!body && i.needs_approval ? (
          <Text variant="caption" tone="muted" style={styles.center}>
            {t.join.needsApproval(i.invited_by)}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.lg, alignItems: 'center' },
  text: { gap: space.xs, alignSelf: 'stretch' },
  center: { textAlign: 'center' },
});
