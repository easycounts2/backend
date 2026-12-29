import { allRows, buildMyData } from '../myData';

const base = {
  userId: 'u1',
  email: 'ana@example.com',
  profile: { id: 'u1', display_name: 'Ana' },
  consents: [{ kind: 'terms', granted: true }],
  memberships: [{ id: 'm1', group_id: 'g1' }],
  expenses: [{ id: 'e1' }],
  payers: [
    { expense_id: 'e1', member_id: 'm1', amount_cents: 9000 },
    { expense_id: 'e1', member_id: 'm2', amount_cents: 0 },
  ],
  shares: [
    { expense_id: 'e1', member_id: 'm1', amount_cents: 4500 },
    { expense_id: 'e1', member_id: 'm2', amount_cents: 4500 },
  ],
  approvals: [{ member_id: 'm2', decision: 'accepted' }],
  messages: [{ member_id: 'm1', body: 'hola' }],
  settlements: [
    { id: 's1', from_member: 'm2', to_member: 'm1' },
    { id: 's2', from_member: 'm2', to_member: 'm3' },
  ],
  notificationPrefs: [],
  recurring: [
    { id: 'r1', created_by: 'u2', payer_member: 'm2', members: ['m2', 'm1'] },
    { id: 'r2', created_by: 'u2', payer_member: 'm2', members: ['m2', 'm3'] },
  ],
  preapprovals: [
    { id: 'p1', requested_by_member: 'm1', decided_by_member: 'm2' },
    { id: 'p2', requested_by_member: 'm2', decided_by_member: 'm3' },
  ],
  joinRequests: [
    { id: 'j1', user_id: 'u1' },
    { id: 'j2', user_id: 'u9' },
  ],
  children: [
    { id: 'c1', group_id: 'g1' },
    { id: 'c2', group_id: 'g2' },
  ],
  reports: [
    { id: 'i1', created_by: 'u1', content: { members: ['Bruno'] } },
    { id: 'i2', created_by: 'u2' },
  ],
  agreements: [{ member_id: 'm1' }, { member_id: 'm2' }],
  permissions: [{ group_id: 'g1', intact: true, list: [] }],
  referralCodes: [],
  bankWaitlist: [],
  denuncias: [{ reference: 'A1B2C-3D4E5', status: 'recibida' }],
  goals: [{ goal: 'Lisboa', amount_cents: 5000 }],
  personal: { entries: [{ concept: 'Zapatos', amount_cents: 5990 }] },
  receipts: [{ path: 'g1/e1/uno.jpg', expense_id: 'e1' }],
  others: { devices: [{ platform: 'ios' }], groups_i_left: [{ group: { id: 'g9' } }] },
};

describe('buildMyData', () => {
  it('incluye solo tus filas, nunca las de otras personas del grupo', () => {
    const d = buildMyData(base, new Date('2026-12-21T10:00:00Z'));
    expect(d.my_shares_in_expenses).toEqual([{ expense_id: 'e1', member_id: 'm1', amount_cents: 4500 }]);
    expect(d.my_payments_in_expenses).toHaveLength(1);
    expect(d.my_decisions).toEqual([]);
    expect(d.my_messages).toHaveLength(1);
    expect(d.settlements.map((s) => s.id)).toEqual(['s1']);
    expect(d.generated_at).toBe('2026-12-21T10:00:00.000Z');
    expect(d.account).toEqual({ id: 'u1', email: 'ana@example.com' });
  });

  it('recurrentes, preaprobaciones, peticiones, hijos e informes: solo lo tuyo', () => {
    const d = buildMyData(base);
    const ids = (l: Record<string, unknown>[]) => l.map((r) => r.id);
    expect(ids(d.recurring_expenses)).toEqual(['r1']);
    expect(ids(d.my_preapprovals)).toEqual(['p1']);
    expect(ids(d.my_join_requests)).toEqual(['j1']);
    expect(ids(d.children)).toEqual(['c1']);
    expect(ids(d.reports_i_created)).toEqual(['i1']);
    expect(d.my_agreements).toHaveLength(1);
    expect(d.permission_history).toHaveLength(1);
  });

  it('quien solo observa no se lleva los nombres de los hijos', () => {
    const d = buildMyData({ ...base, memberships: [{ id: 'm1', group_id: 'g1', role: 'observer' }] });
    expect(d.children).toEqual([]);
  });

  it('lee todas las páginas y no calla un error', async () => {
    const page = jest.fn(async (from: number, to: number) => ({
      data: Array.from({ length: Math.max(0, Math.min(to + 1, 1203) - from) }, (_, i) => ({ id: from + i })),
      error: null,
    }));
    expect(await allRows(page)).toHaveLength(1203);
    expect(page).toHaveBeenCalledTimes(3);
    await expect(allRows(async () => ({ data: null, error: new Error('sin red') }))).rejects.toThrow('sin red');
  });

  it('dice qué datos se quedan solo en el dispositivo', () => {
    expect(buildMyData(base).kept_only_on_this_device.length).toBeGreaterThan(0);
  });

  it('lleva dispositivos, grupos dejados y dónde está cada recibo; el texto de los informes va en su archivo', () => {
    const d = buildMyData(base);
    expect(d.devices_with_notices).toHaveLength(1);
    expect(d.groups_i_left).toHaveLength(1);
    expect(d.reports_i_sent).toHaveLength(1);
    expect(d.my_receipts[0]!.file).toBe('recibos/e1/uno.jpg');
    expect(JSON.stringify(d.reports_i_created)).not.toContain('Bruno');
  });
});
