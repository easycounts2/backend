import {
  assignableRoles,
  canRemove,
  invitableRoles,
  isInvitationActive,
  mustTransferBeforeLeaving,
  myMember,
  sortMembers,
} from '../rules';
import type { Member, MemberRole } from '../types';

const member = (id: string, role: MemberRole, user: string | null, extra: Partial<Member> = {}): Member => ({
  id,
  group_id: 'g',
  user_id: user,
  display_name: id,
  role,
  joined_at: '2026-12-21T00:00:00Z',
  left_at: null,
  ...extra,
});

const ana = member('Ana', 'owner', 'u-ana');
const bruno = member('Bruno', 'admin', 'u-bruno');
const carla = member('Carla', 'member', 'u-carla');
const hijo = member('Hijo', 'member', null);
const abogada = member('Abogada', 'observer', 'u-abogada');
const group = { members: [ana, bruno, carla, hijo, abogada, member('Ida', 'member', 'u-ida', { left_at: 'x' })] };

describe('reglas de grupos', () => {
  it('encuentra mi miembro activo', () => {
    expect(myMember(group, 'u-carla')?.id).toBe('Carla');
    expect(myMember(group, 'u-ida')).toBeNull();
    expect(myMember(group, null)).toBeNull();
  });

  it('solo el owner invita admins; nadie invita owners', () => {
    expect(invitableRoles('owner')).toEqual(['member', 'observer', 'admin']);
    expect(invitableRoles('admin')).toEqual(['member', 'observer']);
    expect(invitableRoles('member')).toEqual([]);
    expect(invitableRoles('observer')).toEqual([]);
  });

  it('roles asignables respetan la jerarquía', () => {
    expect(assignableRoles('owner', carla, 'u-ana')).toEqual(['observer', 'admin', 'owner']);
    expect(assignableRoles('owner', hijo, 'u-ana')).toEqual(['observer']);
    expect(assignableRoles('admin', carla, 'u-bruno')).toEqual(['observer']);
    expect(assignableRoles('admin', ana, 'u-bruno')).toEqual([]);
    expect(assignableRoles('admin', bruno, 'u-bruno')).toEqual([]);
    expect(assignableRoles('member', hijo, 'u-carla')).toEqual([]);
  });

  it('quitar: nunca al owner ni a uno mismo; un admin no quita a otro admin', () => {
    expect(canRemove('owner', bruno, 'u-ana')).toBe(true);
    expect(canRemove('owner', ana, 'u-ana')).toBe(false);
    expect(canRemove('admin', carla, 'u-bruno')).toBe(true);
    expect(canRemove('admin', member('B2', 'admin', 'u-b2'), 'u-bruno')).toBe(false);
    expect(canRemove('member', hijo, 'u-carla')).toBe(false);
  });

  it('el owner traspasa antes de salir si queda alguien con cuenta', () => {
    expect(mustTransferBeforeLeaving(group, 'u-ana')).toBe(true);
    expect(mustTransferBeforeLeaving({ members: [ana, hijo, abogada] }, 'u-ana')).toBe(false);
    expect(mustTransferBeforeLeaving(group, 'u-carla')).toBe(false);
  });

  it('invitación activa: ni anulada, ni caducada, ni agotada', () => {
    const now = new Date('2026-12-21T10:00:00Z');
    const base = {
      id: 'i',
      role: 'member' as const,
      created_at: '',
      max_uses: 2,
      uses: 0,
      revoked_at: null,
      needs_approval: false,
    };
    expect(isInvitationActive({ ...base, expires_at: '2026-12-28T00:00:00Z' }, now)).toBe(true);
    expect(isInvitationActive({ ...base, expires_at: '2026-12-20T00:00:00Z' }, now)).toBe(false);
    expect(isInvitationActive({ ...base, expires_at: '2026-12-28T00:00:00Z', uses: 2 }, now)).toBe(false);
    expect(isInvitationActive({ ...base, expires_at: '2026-12-28T00:00:00Z', revoked_at: 'x' }, now)).toBe(false);
  });

  it('ordena: owner, admins, miembros, sin cuenta, observadores', () => {
    expect(sortMembers([abogada, hijo, carla, bruno, ana]).map((m) => m.id)).toEqual([
      'Ana',
      'Bruno',
      'Carla',
      'Hijo',
      'Abogada',
    ]);
  });
});
