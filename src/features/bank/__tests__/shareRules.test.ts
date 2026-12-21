import { emptyInbox, type InboxState } from '../rules';
import {
  autoShareCandidates,
  matchShareRule,
  merchantOf,
  suggestionFor,
  uuidFromHex,
  type ShareRule,
} from '../shareRules';
import type { BankTransaction } from '../types';

const tx = (
  id: string,
  concept: string,
  cents: number,
  category: string | null,
  date = '2026-12-20',
): BankTransaction => ({
  id,
  accountId: 'a',
  date,
  rawConcept: concept,
  amountCents: cents,
  currency: 'EUR',
  suggestedCategory: category,
});

const rule = (p: Partial<ShareRule>): ShareRule => ({
  id: p.id ?? 'r',
  merchant: null,
  category: null,
  maxAmountCents: null,
  groupId: 'piso',
  action: 'suggest',
  createdAt: '2026-12-01T10:00:00Z',
  ...p,
});

const mercadona = tx('t1', 'COMPRA TARJ 4532********1234 MERCADONA VALENCIA', -6345, 'supermercado');
const farmacia = tx('t2', 'COMPRA TARJ 4532********1234 FARMACIA LÓPEZ', -1890, 'salud');
const nomina = tx('t3', 'NOMINA EMPRESA DEMO SL', 185000, null);

describe('reglas para compartir desde el banco', () => {
  it('el comercio se compara sin mayúsculas, acentos ni datos bancarios', () => {
    expect(merchantOf(farmacia)).toBe('farmacia lopez');
    expect(matchShareRule(farmacia, [rule({ merchant: 'Farmacia López' })])).not.toBeNull();
    expect(matchShareRule(mercadona, [rule({ merchant: '4532' })])).toBeNull();
  });

  it('gana la regla más concreta: comercio > categoría > importe', () => {
    const rules = [
      rule({ id: 'cat', category: 'supermercado', groupId: 'pareja' }),
      rule({ id: 'merc', merchant: 'mercadona', groupId: 'piso' }),
      rule({ id: 'todo', groupId: 'viaje' }),
    ];
    expect(matchShareRule(mercadona, rules)?.id).toBe('merc');
    expect(matchShareRule(farmacia, rules)?.id).toBe('todo');
  });

  it('respeta el importe máximo y nunca toca ingresos', () => {
    expect(matchShareRule(mercadona, [rule({ maxAmountCents: 5000 })])).toBeNull();
    expect(matchShareRule(mercadona, [rule({ maxAmountCents: 6345 })])).not.toBeNull();
    expect(matchShareRule(nomina, [rule({})])).toBeNull();
  });
});

describe('compartir automático: solo con regla explícita y nunca hacia atrás', () => {
  const auto = rule({ merchant: 'mercadona', action: 'auto', createdAt: '2026-12-15T09:00:00Z' });
  const old = tx('t0', mercadona.rawConcept, -2000, 'supermercado', '2026-12-10');

  it('sin regla «auto» no se comparte nada solo', () => {
    expect(autoShareCandidates([mercadona], [rule({ merchant: 'mercadona' })], emptyInbox, ['piso'])).toEqual([]);
  });
  it('solo movimientos desde el día de la regla', () => {
    const got = autoShareCandidates([mercadona, old], [auto], emptyInbox, ['piso']);
    expect(got.map((x) => x.tx.id)).toEqual(['t1']);
  });
  it('nunca lo ya compartido, lo oculto ni a un grupo donde ya no puedes apuntar', () => {
    const shared: InboxState = { ...emptyInbox, shared: { t1: { groupId: 'piso', expenseId: 'e', at: 'x' } } };
    expect(autoShareCandidates([mercadona], [auto], shared, ['piso'])).toEqual([]);
    expect(autoShareCandidates([mercadona], [auto], { ...emptyInbox, hidden: ['t1'] }, ['piso'])).toEqual([]);
    expect(autoShareCandidates([mercadona], [auto], emptyInbox, ['pareja'])).toEqual([]);
    // Si lo deshiciste, no vuelve a compartirse solo.
    expect(autoShareCandidates([mercadona], [auto], { ...emptyInbox, dismissed: ['t1'] }, ['piso'])).toEqual([]);
  });
});

describe('sugerencias transparentes y desactivables', () => {
  it('explica que viene de tu regla', () => {
    const s = suggestionFor(mercadona, [rule({ merchant: 'mercadona' })], emptyInbox, [], ['piso']);
    expect(s?.reason.kind).toBe('rule');
    expect(s?.groupId).toBe('piso');
  });
  it('aprende del último grupo con el que compartiste ese comercio', () => {
    const before = tx('t9', mercadona.rawConcept, -1000, 'supermercado', '2026-12-01');
    const inbox: InboxState = {
      ...emptyInbox,
      shared: { t9: { groupId: 'pareja', expenseId: 'e', at: '2026-12-01' } },
    };
    const s = suggestionFor(mercadona, [], inbox, [before, mercadona], ['pareja']);
    expect(s).toEqual({ groupId: 'pareja', reason: { kind: 'history', merchant: 'Mercadona valencia' } });
  });
  it('desactivadas o descartadas no aparecen', () => {
    const r = [rule({ merchant: 'mercadona' })];
    expect(suggestionFor(mercadona, r, { ...emptyInbox, suggestionsOff: true }, [], ['piso'])).toBeNull();
    expect(suggestionFor(mercadona, r, { ...emptyInbox, dismissed: ['t1'] }, [], ['piso'])).toBeNull();
  });
});

it('la clave de cliente es un UUID válido y estable', () => {
  const hex = 'a'.repeat(64);
  expect(uuidFromHex(hex)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(uuidFromHex(hex)).toBe(uuidFromHex(hex));
});
