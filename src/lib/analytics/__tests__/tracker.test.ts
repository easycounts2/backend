import { BATCH, createTracker, MAX_QUEUE, type KeyValue } from '../tracker';

function memory(): KeyValue & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
}

describe('medición con permiso', () => {
  it('sin permiso no guarda nada, ni identificador', async () => {
    const s = memory();
    const t = createTracker(s);
    expect(await t.getConsent()).toBe('unset');
    expect(await t.track('demo_opened')).toBeNull();
    expect(await t.opened()).toBeNull();
    expect(s.data.size).toBe(0);
  });

  it('antes de preguntar, la sesión espera en memoria: si acepta entra; si no, desaparece', async () => {
    const s = memory();
    const t = createTracker(s, () => new Date('2026-12-21T10:00:00Z'));
    await t.track('signup_completed', { method: 'email' });
    expect(await t.isFirst('group_created')).toBe(true);
    expect(await t.isFirst('group_created')).toBe(false);
    await t.track('group_created', { template: 'flat', first: true });
    expect(s.data.size).toBe(0);
    await t.setConsent(true);
    expect((await t.pending()).map((e) => e.name)).toEqual(['signup_completed', 'group_created']);
    expect(await t.isFirst('group_created')).toBe(false);

    const s2 = memory();
    const no = createTracker(s2);
    await no.track('signup_completed', { method: 'email' });
    await no.setConsent(false);
    await no.setConsent(true);
    expect(await no.pending()).toEqual([]);
  });

  it('con permiso guarda solo lo limpio', async () => {
    const s = memory();
    const t = createTracker(s, () => new Date('2026-12-21T10:00:00Z'));
    await t.setConsent(true);
    // @ts-expect-error: amount_cents no existe en el catálogo; si alguien lo fuerza, se descarta
    const ev = await t.track('expense_created', { first: true, amount_cents: 8420 });
    expect(ev?.props).toEqual({ first: true });
    const q = await t.pending();
    expect(q).toHaveLength(1);
    expect(JSON.stringify(q)).not.toContain('8420');
  });

  it('retirar el permiso borra la cola y el identificador', async () => {
    const s = memory();
    const t = createTracker(s);
    await t.setConsent(true);
    const first = await t.track('demo_opened');
    await t.setConsent(false);
    expect(await t.pending()).toEqual([]);
    expect(s.data.get('easycounts.analytics.install')).toBeUndefined();
    await t.setConsent(true);
    const second = await t.track('demo_opened');
    expect(second?.install).not.toBe(first?.install);
  });

  it('una apertura por día como mucho', async () => {
    let now = new Date('2026-12-21T08:00:00Z');
    const t = createTracker(memory(), () => now);
    await t.setConsent(true);
    expect(await t.opened()).not.toBeNull();
    now = new Date('2026-12-21T20:00:00Z');
    expect(await t.opened()).toBeNull();
    now = new Date('2026-12-22T08:00:00Z');
    expect(await t.opened()).not.toBeNull();
  });

  it('trackOnce e isFirst solo dan la primera vez', async () => {
    const t = createTracker(memory());
    await t.setConsent(true);
    expect(await t.trackOnce('g', 'group_created', { first: true })).not.toBeNull();
    expect(await t.trackOnce('g', 'group_created', { first: true })).toBeNull();
    expect(await t.isFirst('e')).toBe(true);
    expect(await t.isFirst('e')).toBe(false);
  });

  it('cronómetro en tramos', async () => {
    let ms = 0;
    const t = createTracker(memory(), () => new Date(ms));
    await t.setConsent(true);
    t.startTimer('signup');
    ms = 41_000;
    const ev = await t.track('signup_completed', { method: 'email', duration: t.stopTimer('signup') });
    expect(ev?.props).toEqual({ method: 'email', duration: '<60s' });
    expect(t.stopTimer('signup')).toBeUndefined();
  });

  it('eventos simultáneos no se pierden y la cola tiene límite', async () => {
    const t = createTracker(memory());
    await t.setConsent(true);
    await Promise.all(Array.from({ length: MAX_QUEUE + 5 }, () => t.track('demo_opened')));
    expect(await t.pending()).toHaveLength(MAX_QUEUE);
  });

  it('flush envía y vacía; si falla, conserva', async () => {
    const t = createTracker(memory());
    await t.setConsent(true);
    await t.track('demo_opened');
    expect(await t.flush()).toBe(0); // sin destino conectado
    t.setSink({ send: async () => Promise.reject(new Error('red')) });
    expect(await t.flush()).toBe(0);
    expect(await t.pending()).toHaveLength(1);
    const sent: unknown[] = [];
    t.setSink({ send: async (b) => void sent.push(...b) });
    expect(await t.flush()).toBe(1);
    expect(sent).toHaveLength(1);
    expect(await t.pending()).toEqual([]);
  });

  it('envía por lotes del tamaño que acepta el servidor', async () => {
    const t = createTracker(memory());
    await t.setConsent(true);
    for (let i = 0; i < BATCH + 3; i++) await t.track('demo_opened');
    const sizes: number[] = [];
    t.setSink({ send: async (b) => void sizes.push(b.length) });
    expect(await t.flush()).toBe(BATCH);
    expect(await t.flush()).toBe(3);
    expect(sizes).toEqual([BATCH, 3]);
  });
});
