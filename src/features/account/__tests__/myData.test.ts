import { buildMyData, myDataFileName } from '../myData';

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

  it('dice qué datos se quedan solo en el dispositivo', () => {
    expect(buildMyData(base).kept_only_on_this_device.length).toBeGreaterThan(0);
  });

  it('nombra el archivo con la fecha', () => {
    expect(myDataFileName(new Date('2026-12-21T10:00:00Z'))).toBe('easycounts-mis-datos-2026-12-21.json');
  });
});
