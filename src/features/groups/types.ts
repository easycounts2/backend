/** Tipos de grupos y miembros tal como los devuelve Supabase (ver supabase/migrations). */
export type GroupKind = 'piso' | 'pareja' | 'viaje' | 'coparentalidad' | 'familia' | 'amigos' | 'evento' | 'otro';
export type MemberRole = 'owner' | 'admin' | 'member' | 'observer';

export interface Member {
  id: string;
  group_id: string;
  user_id: string | null;
  display_name: string;
  role: MemberRole;
  joined_at: string;
  left_at: string | null;
  /** Porcentaje acordado en puntos básicos (6000 = 60 %), o null. */
  default_basis_points?: number | null;
}

export interface Group {
  id: string;
  name: string;
  kind: GroupKind;
  currency: string;
  requires_approval: boolean;
  auto_accept?: boolean;
  /** Días para decidir un gasto pendiente (reglas de aprobación). */
  decision_days?: number;
  archived_at: string | null;
  created_at: string;
  members: Member[];
}

export interface Invitation {
  id: string;
  role: MemberRole;
  expires_at: string;
  max_uses: number;
  uses: number;
  revoked_at: string | null;
  created_at: string;
  /** Quien lo abre pide entrar y alguien que administra decide. */
  needs_approval: boolean;
}

/** Alguien ha pedido entrar con un enlace que necesita aprobación. */
export interface JoinRequest {
  id: string;
  display_name: string;
  role: MemberRole;
  created_at: string;
}
export type JoinStatus = 'pending' | 'accepted' | 'rejected';

export type InvitationStatus = 'valida' | 'revocada' | 'caducada' | 'agotada' | 'archivado';

export interface InvitationPreview {
  group_id: string;
  group_name: string;
  group_kind: GroupKind;
  currency: string;
  role: MemberRole;
  invited_by: string;
  members: number;
  status: InvitationStatus;
  already_member: boolean;
  unclaimed: { id: string; display_name: string }[];
  needs_approval: boolean;
  /** Mi petición para entrar, si la hay. */
  request_status: JoinStatus | null;
}
