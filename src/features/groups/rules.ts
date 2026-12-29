/**
 * Reglas de grupos que la app necesita para enseñar u ocultar botones.
 * La base de datos las vuelve a comprobar todas: esto solo evita ofrecer lo que va a fallar.
 */
import type { Group, Invitation, Member, MemberRole } from './types';

export const activeMembers = (g: Pick<Group, 'members'>) => g.members.filter((m) => !m.left_at);

export function myMember(g: Pick<Group, 'members'>, userId: string | null | undefined): Member | null {
  if (!userId) return null;
  return activeMembers(g).find((m) => m.user_id === userId) ?? null;
}

export const isAdminRole = (r: MemberRole | null | undefined) => r === 'owner' || r === 'admin';
/** Un invitado sin cuenta ve y decide lo suyo, pero no apunta: el servidor se lo rechazaría. */
export const canWrite = (r: MemberRole | null | undefined, guest = false) =>
  !guest && (r === 'owner' || r === 'admin' || r === 'member');

/** Roles con los que `mine` puede invitar (nadie invita como owner; solo el owner invita admins). */
export function invitableRoles(mine: MemberRole | null | undefined): MemberRole[] {
  if (mine === 'owner') return ['member', 'observer', 'admin'];
  if (mine === 'admin') return ['member', 'observer'];
  return [];
}

/** Roles que `mine` puede dar a `target`. Vacío si no puede tocarlo. */
export function assignableRoles(
  mine: MemberRole | null | undefined,
  target: Member,
  myUserId: string | null,
): MemberRole[] {
  if (!isAdminRole(mine) || target.left_at || (myUserId && target.user_id === myUserId)) return [];
  if (mine === 'admin' && isAdminRole(target.role)) return [];
  const base: MemberRole[] = ['member', 'observer'];
  if (mine === 'owner' && target.user_id) base.push('admin', 'owner');
  return base.filter((r) => r !== target.role);
}

export function canRemove(mine: MemberRole | null | undefined, target: Member, myUserId: string | null): boolean {
  if (!isAdminRole(mine) || target.left_at || target.role === 'owner') return false;
  if (myUserId && target.user_id === myUserId) return false;
  return !(mine === 'admin' && target.role === 'admin');
}

/** El owner solo puede salir si no quedan otras personas con cuenta que puedan heredar el grupo. */
export function mustTransferBeforeLeaving(g: Pick<Group, 'members'>, userId: string | null): boolean {
  const me = myMember(g, userId);
  if (me?.role !== 'owner') return false;
  return activeMembers(g).some((m) => m.user_id && m.user_id !== userId && m.role !== 'observer');
}

/** Quién puede quedarse a cargo si te vas siendo propietario. Vacío: no hace falta elegir a nadie. */
export function heirs(g: Pick<Group, 'members'>, userId: string | null): Member[] {
  if (!mustTransferBeforeLeaving(g, userId)) return [];
  return sortMembers(activeMembers(g)).filter((m) => m.user_id && m.user_id !== userId && m.role !== 'observer');
}

export function isInvitationActive(inv: Invitation, now = new Date()): boolean {
  return !inv.revoked_at && new Date(inv.expires_at) > now && inv.uses < inv.max_uses;
}

/** Orden de la lista de miembros: owner, admins, miembros, sin cuenta, observadores. */
export function sortMembers(members: Member[]): Member[] {
  const rank: Record<MemberRole, number> = { owner: 0, admin: 1, member: 2, observer: 4 };
  const score = (m: Member) => rank[m.role] + (m.role === 'member' && !m.user_id ? 1 : 0);
  return [...members].sort((a, b) => score(a) - score(b) || a.display_name.localeCompare(b.display_name, 'es'));
}
