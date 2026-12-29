import type { Slice } from '@/features/home/money';

import { dayMarks, monthEntries } from '../view';

const member = (id: string, user: string, name: string) => ({
  id,
  user_id: user,
  display_name: name,
  role: 'member',
  left_at: null,
});
const slice = (id: string, payer: 'me' | 'other', day: string): Slice =>
  ({
    group: {
      id,
      name: `Grupo ${id}`,
      currency: 'EUR',
      members: [member(`${id}-me`, 'yo', 'Eva'), member(`${id}-other`, 'otra', 'Alex')],
    },
    expenses: [],
    balances: [],
    rules: [
      {
        id: `r-${id}`,
        description: `Recibo ${id}`,
        amount_cents: 3901,
        payer_member: `${id}-${payer}`,
        members: [`${id}-me`, `${id}-other`],
        frequency: 'monthly',
        anchor_on: day,
        next_on: day,
        active: true,
      },
    ],
  }) as unknown as Slice;

it('junta los recibos de todos los grupos por fecha y dice quién paga', () => {
  const { coming } = monthEntries(
    [slice('b', 'other', '2027-01-20'), slice('a', 'me', '2027-01-05')],
    'yo',
    '2027-01-01',
  );
  expect(coming.map((e) => [e.date, e.group, e.yours, e.payerName])).toEqual([
    ['2027-01-05', 'Grupo a', true, 'Eva'],
    ['2027-01-20', 'Grupo b', false, 'Alex'],
  ]);
});

it('un día con recibos tuyos y de otra persona se marca como de los dos', () => {
  const { coming } = monthEntries(
    [slice('a', 'me', '2027-01-05'), slice('b', 'other', '2027-01-05')],
    'yo',
    '2027-01-01',
  );
  expect([...dayMarks(coming)]).toEqual([['2027-01-05', 'both']]);
});

it('un recibo fijo se repite en los meses siguientes', () => {
  expect(monthEntries([slice('a', 'me', '2027-01-05')], 'yo', '2027-03-01').coming.map((e) => e.date)).toEqual([
    '2027-03-05',
  ]);
});
