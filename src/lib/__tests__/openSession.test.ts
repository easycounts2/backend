import type { Session } from '@supabase/supabase-js';

import { openSession } from '../openSession';

const s = (id: string) => ({ user: { id } }) as Session;
const never = () => new Promise<Session | null>(() => undefined);

describe('con qué sesión se abre la app', () => {
  it('con red, la renovada', async () => {
    const stored = jest.fn();
    expect(await openSession({ fresh: async () => s('nueva'), stored, offline: false })).toEqual(s('nueva'));
    expect(stored).not.toHaveBeenCalled();
  });

  it('sin red, la guardada, sin esperar', async () => {
    expect(await openSession({ fresh: never, stored: async () => s('guardada'), offline: true })).toEqual(
      s('guardada'),
    );
  });

  it('con una red que no responde, la guardada al cabo de un rato', async () => {
    const r = await openSession({ fresh: never, stored: async () => s('guardada'), offline: false, patience: 5 });
    expect(r).toEqual(s('guardada'));
  });

  it('sin sesión guardada, no hay sesión', async () => {
    expect(await openSession({ fresh: async () => null, stored: async () => null, offline: false })).toBeNull();
    const broken = () => Promise.reject(new Error('almacén'));
    expect(await openSession({ fresh: broken, stored: async () => null, offline: false })).toBeNull();
  });
});
