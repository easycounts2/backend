import { attemptFor } from '../attempt';

describe('clave de una operación con dinero', () => {
  let n = 0;
  const newKey = () => `clave-${++n}`;
  const pay = { from: 'bruno', to: 'ana', amountCents: 2675 };

  it('el mismo pago, revisado dos veces, lleva la misma clave', () => {
    const first = attemptFor(null, pay, newKey);
    expect(attemptFor(first, { ...pay }, newKey)).toBe(first);
  });

  it('si cambia algo, es otro pago y lleva otra', () => {
    const first = attemptFor(null, pay, newKey);
    expect(attemptFor(first, { ...pay, amountCents: 2676 }, newKey).key).not.toBe(first.key);
  });
});
