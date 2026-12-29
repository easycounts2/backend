/**
 * Acceso a grupos en Supabase. Todo lo que cambia miembros o invitaciones va por funciones
 * del servidor (rpc), que comprueban permisos; la app nunca escribe esas tablas directamente.
 */
import { isNetworkError } from '@/features/expenses/outbox';
import { t } from '@/i18n';
import { serverMessage } from '@/i18n/serverMessages';
import { isGuestSession } from '@/lib/guest';
import { supabase } from '@/lib/supabase';

import type { Group, GroupKind, Invitation, InvitationPreview, JoinRequest, JoinStatus, MemberRole } from './types';

const GROUP_COLUMNS =
  'id, name, kind, currency, requires_approval, auto_accept, decision_days, archived_at, created_at, members:group_members!group_members_group_id_fkey(id, group_id, user_id, display_name, role, joined_at, left_at, default_basis_points)';

export class GroupError extends Error {}

function db() {
  if (!supabase) throw new GroupError(t.auth.errors.notConfigured);
  return supabase;
}

/** Los mensajes de las funciones del servidor ya están en castellano; el resto se traduce aquí. */
export function groupErrorMessage(e: unknown): string {
  const err = e as { code?: string; message?: string } | null;
  if (e instanceof GroupError) return e.message;
  if (!err) return t.auth.errors.unknown;
  if (isNetworkError(e)) return t.auth.errors.network;
  if (['42501', '22023', 'P0002', 'cuenta_bloqueada', '429'].includes(err.code ?? '') && err.message)
    return serverMessage(err.message);
  return t.auth.errors.unknown;
}

async function run<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}

export async function listGroups(): Promise<Group[]> {
  if (!supabase) return [];
  const rows = await run(
    db().from('groups').select(GROUP_COLUMNS).order('archived_at', { nullsFirst: true }).order('created_at', {
      ascending: false,
    }),
  );
  return (rows ?? []) as Group[];
}

export async function getGroup(id: string): Promise<Group | null> {
  const row = await run(db().from('groups').select(GROUP_COLUMNS).eq('id', id).maybeSingle());
  return (row as Group | null) ?? null;
}

/** Quien crea el grupo dice con qué código llegó (premia a quien invitó cuando el grupo arranca). */
export async function redeemReferral(groupId: string, code: string): Promise<void> {
  await run(db().rpc('canjear_referido', { p_group: groupId, p_code: code }));
}

export async function createGroup(input: {
  name: string;
  kind: GroupKind;
  currency: string;
  requiresApproval?: boolean;
  /** La misma en cada reintento: si se perdió la respuesta, devuelve el grupo ya creado en vez de otro. */
  clientKey: string;
}): Promise<string> {
  return run(
    db().rpc('crear_grupo', {
      p_name: input.name,
      p_kind: input.kind,
      p_currency: input.currency,
      p_requires_approval: input.requiresApproval,
      p_client_key: input.clientKey,
    }),
  ) as Promise<string>;
}

export async function updateGroup(
  id: string,
  changes: Partial<{
    name: string;
    kind: GroupKind;
    currency: string;
    requires_approval: boolean;
    auto_accept: boolean;
  }>,
) {
  await run(db().from('groups').update(changes).eq('id', id));
}

export async function listInvitations(groupId: string): Promise<Invitation[]> {
  const rows = await run(
    db()
      .from('group_invitations')
      .select('id, role, expires_at, max_uses, uses, revoked_at, created_at, needs_approval')
      .eq('group_id', groupId)
      .is('revoked_at', null)
      .order('created_at', { ascending: false }),
  );
  return (rows ?? []) as Invitation[];
}

export async function createInvitation(
  groupId: string,
  role: MemberRole,
  opts: { days?: number; maxUses?: number; needsApproval?: boolean } = {},
): Promise<{ invitation_id: string; token: string; expires_at: string }> {
  const rows = (await run(
    db().rpc('crear_invitacion', {
      p_group: groupId,
      p_role: role,
      p_days: opts.days ?? 7,
      p_max_uses: opts.maxUses ?? 20,
      p_needs_approval: opts.needsApproval,
    }),
  )) as { invitation_id: string; token: string; expires_at: string }[];
  if (!rows?.[0]) throw new GroupError(t.auth.errors.unknown);
  return rows[0];
}

export const revokeInvitation = (id: string) => run(db().rpc('revocar_invitacion', { p_invitation: id }));

export async function previewInvitation(token: string): Promise<InvitationPreview | null> {
  const rows = (await run(db().rpc('ver_invitacion', { p_token: token }))) as InvitationPreview[];
  return rows?.[0] ?? null;
}

/** `name`, solo para invitados sin cuenta: así aparecen con su nombre y no como «Invitado». */
export async function joinWithInvitation(token: string, memberId?: string | null, name?: string): Promise<string> {
  if (await isGuestSession()) {
    return run(
      db().rpc('unirse_como_invitado', { p_token: token, p_member: memberId ?? undefined, p_name: name }),
    ) as Promise<string>;
  }
  return run(db().rpc('unirse_con_invitacion', { p_token: token, p_member: memberId ?? undefined })) as Promise<string>;
}

/** Con un enlace que necesita aprobación: se pide y se espera. `name`, solo para invitados sin cuenta. */
export const requestToJoin = (token: string, name?: string) =>
  run(db().rpc('pedir_entrada', { p_token: token, p_name: name })) as Promise<JoinStatus>;

export async function listJoinRequests(groupId: string): Promise<JoinRequest[]> {
  const rows = await run(
    db()
      .from('group_join_requests')
      .select('id, display_name, role, created_at')
      .eq('group_id', groupId)
      .eq('status', 'pending')
      .order('created_at'),
  );
  return (rows ?? []) as JoinRequest[];
}

/** `memberId`: «es Bruno», alguien que ya estaba apuntado sin cuenta y se queda con sus gastos. */
export const decideJoin = (requestId: string, accept: boolean, memberId?: string) =>
  run(db().rpc('decidir_entrada', { p_request: requestId, p_accept: accept, p_member: memberId }));

export const addMemberWithoutAccount = (groupId: string, name: string) =>
  run(db().rpc('anadir_miembro_sin_cuenta', { p_group: groupId, p_name: name })) as Promise<string>;

export const renameMember = (memberId: string, name: string) =>
  run(db().rpc('renombrar_miembro', { p_member: memberId, p_name: name }));

export const changeRole = (memberId: string, role: MemberRole) =>
  run(db().rpc('cambiar_rol', { p_member: memberId, p_role: role }));

export const removeMember = (memberId: string) => run(db().rpc('quitar_miembro', { p_member: memberId }));

export const leaveGroup = (groupId: string) => run(db().rpc('salir_del_grupo', { p_group: groupId }));

export const archiveGroup = (groupId: string, archived: boolean) =>
  run(db().rpc('archivar_grupo', { p_group: groupId, p_archived: archived }));
