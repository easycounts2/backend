import type { SaveExpenseInput } from '../api';
import { discard, enqueue, flushOutbox, isNetworkError } from '../outbox';

const input = (k: string): SaveExpenseInput => ({
  groupId: 'g',
  description: k,
  amountCents: 9000,
  payers: [{ member_id: 'a', amount_cents: 9000 }],
  shares: [
    { member_id: 'a', amount_cents: 4500 },
    { member_id: 'b', amount_cents: 4500 },
  ],
  split: 'equal',
  category: null,
  spentAt: '2026-12-21',
  note: null,
  isExtraordinary: false,
  preapprovalId: null,
  clientKey: k,
});

describe('bandeja sin conexión', () => {
  it('reconoce errores de red y no los del servidor', () => {
    expect(isNetworkError({ message: 'TypeError: Failed to fetch' })).toBe(true);
    expect(isNetworkError(new Error('Network request failed'))).toBe(true);
    expect(isNetworkError({ message: 'No eres miembro de este grupo', code: 'P0001' })).toBe(false);
  });

  it('solo encola altas con clave y no repite la misma', () => {
    let q = enqueue([], input('k1'));
    q = enqueue(q, input('k1'));
    expect(q).toHaveLength(1);
    expect(() => enqueue([], { ...input('k2'), expenseId: 'e1' })).toThrow();
    expect(() => enqueue([], { ...input('k3'), clientKey: null })).toThrow();
  });

  it('envía en orden, se para sin red y conserva lo pendiente', async () => {
    const q = [input('k1'), input('k2'), input('k3')].reduce(
      (acc, i) => enqueue(acc, i),
      [] as ReturnType<typeof enqueue>,
    );
    const sentKeys: string[] = [];
    const save = async (i: SaveExpenseInput) => {
      if (i.clientKey === 'k2') throw new TypeError('Network request failed');
      sentKeys.push(i.clientKey!);
    };
    const r = await flushOutbox(q, save, () => 'x');
    expect(sentKeys).toEqual(['k1']);
    expect(r).toMatchObject({ sent: 1, offline: true });
    expect(r.items.map((x) => x.clientKey)).toEqual(['k2', 'k3']);
  });

  it('un rechazo del servidor queda marcado y no bloquea los demás', async () => {
    const q = enqueue(enqueue([], input('k1')), input('k2'));
    const save = async (i: SaveExpenseInput) => {
      if (i.clientKey === 'k1') throw { message: 'Ya no estás en el grupo', code: 'P0001' };
    };
    const r = await flushOutbox(q, save, (e) => (e as { message: string }).message);
    expect(r.sent).toBe(1);
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ clientKey: 'k1', failed: 'Ya no estás en el grupo' });
    // No se reintenta un rechazo; se descarta a mano.
    const again = await flushOutbox(
      r.items,
      async () => {
        throw new Error('no debería llamarse');
      },
      () => 'x',
    );
    expect(again.sent).toBe(0);
    expect(discard(again.items, 'k1')).toEqual([]);
  });

  it('reenviar un alta que ya llegó no duplica: la clave es la misma', async () => {
    const seen = new Set<string>();
    const save = async (i: SaveExpenseInput) => {
      seen.add(i.clientKey!);
    };
    const q = enqueue([], input('k1'));
    await flushOutbox(q, save, () => 'x');
    await flushOutbox(q, save, () => 'x');
    expect(seen.size).toBe(1);
  });
});
