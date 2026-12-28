/** @jest-environment node */
import {
  aCentimos,
  type Almacen,
  atender,
  cifrar,
  descifrar,
  type Manos,
  type Proveedor,
  volver,
} from '../../../../supabase/functions/banco/nucleo';
import { buscarProveedor } from '../../../../supabase/functions/banco/proveedores';
import { simulado } from '../../../../supabase/functions/banco/proveedores/simulado';

const CLAVE = btoa('0123456789abcdef0123456789abcdef');
const HOY = new Date('2027-01-10T10:00:00Z');
const DESDE = '2026-12-01';

/** La base, en memoria, con las mismas reglas que prueba banco_infraestructura_test.sql. */
function montar(cambios: Partial<Proveedor> = {}, encendido = true) {
  const p: Proveedor = { ...simulado(() => HOY), ...cambios };
  const idas = new Map<
    string,
    { estado: string; proveedor: string; banco: string; nombre: string; destino: 'app' | 'web' }
  >();
  const permisos = new Map<
    string,
    { permiso: string; proveedor: string; nombre: string; sobre: string; caduca: string }
  >();
  const ajustes = { encendido, proveedor: 'simulado' as string | null };
  const semana = { quedan: 5, pase: true };
  const almacen: Almacen = {
    ajustes: async () => ajustes,
    empezar: async ({ usuario, ...i }) => (idas.set(usuario, { ...i, proveedor: p.id }), 'bien'),
    destino: async (e) => [...idas.values()].find((i) => i.estado === e)?.destino ?? null,
    canjear: async (u, e) => {
      const i = idas.get(u);
      if (i?.estado !== e) return null;
      idas.delete(u);
      return i;
    },
    guardar: async ({ usuario, ...c }) => void permisos.set(usuario, c),
    leer: async (u) => permisos.get(u) ?? null,
    pedirLectura: async () => {
      if (!semana.pase) return 'sin_pase';
      if (!semana.quedan) return 'semana';
      semana.quedan--;
      return 'bien';
    },
    devolverLectura: async () => void semana.quedan++,
    borrar: async (u, permiso) => void (permisos.get(u)?.permiso === permiso && permisos.delete(u)),
  };
  const h: Manos = {
    almacen,
    proveedor: (id) => (id === 'simulado' ? p : null),
    clave: CLAVE,
    vuelta: 'https://servidor.test/banco',
    web: 'https://web.test/',
    ahora: () => HOY,
  };
  const pide = (u: string, accion: string, resto = {}) =>
    atender(
      u,
      { accion, permiso: accion === 'movimientos' ? permisos.get(u)?.permiso : undefined, ...resto },
      h,
    ) as Promise<any>;
  /** Hasta que la app recibe la vuelta. */
  async function ir(u: string, destino = 'app') {
    const { url } = await pide(u, 'empezar', { banco: 'uno', destino });
    const vuelta = await volver(new URL(url).searchParams, h);
    const q = new URLSearchParams(vuelta.split('?')[1]);
    return { vuelta, estado: q.get('estado')!, codigo: q.get('codigo')! };
  }
  const conectar = async (u: string) => {
    const { estado, codigo } = await ir(u);
    return pide(u, 'terminar', { estado, codigo });
  };
  return { h, pide, ir, conectar, permisos, ajustes, semana, sinProveedor: () => void (h.proveedor = () => null) };
}

describe('importes del banco', () => {
  it.each([
    ['-12.34', -1234],
    ['12.3', 1230],
    ['0.29', 29],
    ['1234567.89', 123456789],
    ['5', 500],
    ['-0.00', 0],
    ['1.5000', 150],
  ])('%s son %i céntimos', (t, n) => expect(aCentimos(t)).toBe(n));
  it.each(['', '1,50', '1.234,50', '12.345', 'abc', '1e3', '--1'])('«%s» no se adivina', (t) =>
    expect(() => aCentimos(t)).toThrow('proveedor'),
  );
});

describe('el permiso guardado', () => {
  it('va cifrado, distinto cada vez y atado a su dueño', async () => {
    const a = await cifrar(CLAVE, 'ana', { sesion: 'secreta' });
    expect(a).not.toContain('secreta');
    expect(a).not.toBe(await cifrar(CLAVE, 'ana', { sesion: 'secreta' }));
    expect(await descifrar(CLAVE, 'ana', a)).toEqual({ sesion: 'secreta' });
    await expect(descifrar(CLAVE, 'bruno', a)).rejects.toThrow();
    await expect(cifrar(btoa('corta'), 'ana', {})).rejects.toThrow('32 bytes');
  });
});

describe('conectar, leer y desconectar', () => {
  it('recorre el camino entero sin guardar movimientos ni cuentas a la vista', async () => {
    const s = montar();
    expect((await s.pide('ana', 'bancos')).bancos).toHaveLength(2);
    const { conexion: c } = await s.conectar('ana');
    expect(c).toMatchObject({ banco: 'Banco simulado Uno', cuentas: [{ ultimos4: '1111' }, { ultimos4: '2222' }] });
    expect(JSON.stringify([...s.permisos])).not.toMatch(/nomina|sesion-uno|1111/);
    const { movimientos } = await s.pide('ana', 'movimientos', { cuentas: ['uno-nomina'], desde: DESDE });
    expect(movimientos.map((m: any) => m.centimos)).toEqual([-4210, -6350, 120000]);
    expect(movimientos.every((m: any) => m.cuenta === 'uno-nomina')).toBe(true);
    await s.pide('ana', 'desconectar');
    expect(s.permisos.size).toBe(0);
    await expect(s.pide('ana', 'movimientos', { cuentas: ['uno-nomina'], desde: DESDE })).rejects.toThrow('caducado');
  });

  it('la vuelta de una persona no conecta la cuenta de otra, ni sirve dos veces', async () => {
    const s = montar();
    const { estado, codigo } = await s.ir('ana');
    await expect(s.pide('bruno', 'terminar', { estado, codigo })).rejects.toThrow('sin_permiso');
    await s.pide('ana', 'terminar', { estado, codigo });
    await expect(s.pide('ana', 'terminar', { estado, codigo })).rejects.toThrow('sin_permiso');
  });

  it('solo se leen cuentas propias y con el permiso en vigor', async () => {
    const s = montar();
    await s.conectar('ana');
    await expect(s.pide('ana', 'movimientos', { cuentas: ['dos-nomina'], desde: DESDE })).rejects.toThrow(
      'sin_permiso',
    );
    await expect(s.pide('bruno', 'movimientos', { cuentas: ['uno-nomina'], desde: DESDE })).rejects.toThrow('caducado');
    await expect(s.pide('ana', 'movimientos', { cuentas: ['uno-nomina'], desde: '2020-01-01' })).rejects.toThrow(
      'peticion',
    );
    s.permisos.get('ana')!.caduca = '2027-01-09T00:00:00Z';
    await expect(s.pide('ana', 'movimientos', { cuentas: ['uno-nomina'], desde: DESDE })).rejects.toThrow('caducado');
  });

  it('hay un tope de lecturas por semana', async () => {
    const s = montar();
    await s.conectar('ana');
    const leer = () => s.pide('ana', 'movimientos', { cuentas: ['uno-nomina'], desde: DESDE });
    for (let i = 0; i < 5; i++) await leer();
    await expect(leer()).rejects.toThrow('semana');
  });

  it('si el banco falla, la lectura no se gasta', async () => {
    const s = montar({ movimientos: async () => Promise.reject(new Error('timeout')) });
    await s.conectar('ana');
    const leer = () => s.pide('ana', 'movimientos', { cuentas: ['uno-nomina'], desde: DESDE });
    for (let i = 0; i < 7; i++) await expect(leer()).rejects.toThrow('proveedor');
    expect(s.semana.quedan).toBe(5);
  });

  it('sin pase no se lee, pero se puede desconectar', async () => {
    const s = montar();
    await s.conectar('ana');
    s.semana.pase = false;
    await expect(s.pide('ana', 'movimientos', { cuentas: ['uno-nomina'], desde: DESDE })).rejects.toThrow('sin_pase');
    expect(await s.pide('ana', 'desconectar')).toEqual({ confirmado: true });
  });

  it('apagado no conecta ni lee, pero deja desconectar', async () => {
    const s = montar();
    await s.conectar('ana');
    s.ajustes.encendido = false;
    await expect(s.pide('ana', 'bancos')).rejects.toThrow('apagado');
    await expect(s.pide('ana', 'movimientos', { cuentas: ['uno-nomina'], desde: DESDE })).rejects.toThrow('apagado');
    expect(await s.pide('ana', 'desconectar')).toEqual({ confirmado: true });
  });

  it('si el proveedor no confirma la baja, no se dice que está hecha', async () => {
    const s = montar({ revocar: async () => Promise.reject(new Error('timeout')) });
    await s.conectar('ana');
    await expect(s.pide('ana', 'desconectar')).rejects.toThrow('proveedor');
    expect(s.permisos.size).toBe(1);
  });

  it('un fallo del proveedor no enseña su mensaje, y un movimiento roto para la lectura', async () => {
    const roto = montar({ bancos: async () => Promise.reject(new Error('IBAN ES12…')) });
    await expect(roto.pide('ana', 'bancos')).rejects.toThrow(/^proveedor$/);
    const raro = montar({
      movimientos: async () => [{ id: 'x', fecha: '2027-01-02', concepto: 'A', centimos: 12.5, divisa: 'EUR' }],
    });
    await raro.conectar('ana');
    await expect(raro.pide('ana', 'movimientos', { cuentas: ['uno-nomina'], desde: DESDE })).rejects.toThrow(
      'proveedor',
    );
  });

  it('renovar retira el permiso anterior, salvo que el banco siga con la misma sesión', async () => {
    const fuera: string[] = [];
    let n = 0;
    const revocar = async (x: string) => void fuera.push(x);
    const base = simulado(() => HOY);
    const s = montar({
      revocar,
      terminar: async (i) => ({ ...(await base.terminar(i)), sesion: `sesion-${n++}` }),
    });
    await s.conectar('ana');
    await s.conectar('ana');
    expect(fuera).toEqual(['sesion-0']);
    fuera.length = 0;
    const igual = montar({ revocar });
    await igual.conectar('ana');
    await igual.conectar('ana');
    expect(fuera).toEqual([]);
  });

  it('desconectar no se atasca: caducado, sin la clave o sin el proveedor', async () => {
    const caducado = montar({ revocar: async () => Promise.reject(new Error('ya no existe')) });
    await caducado.conectar('ana');
    caducado.permisos.get('ana')!.caduca = '2027-01-09T00:00:00Z';
    expect(await caducado.pide('ana', 'desconectar')).toEqual({ confirmado: true });
    const sinClave = montar();
    await sinClave.conectar('ana');
    sinClave.h.clave = btoa('fedcba9876543210fedcba9876543210');
    expect(await sinClave.pide('ana', 'desconectar')).toEqual({ confirmado: false });
    const quitado = montar();
    await quitado.conectar('ana');
    quitado.sinProveedor();
    expect(await quitado.pide('ana', 'desconectar')).toEqual({ confirmado: false });
    for (const s of [caducado, sinClave, quitado]) expect(s.permisos.size).toBe(0);
  });

  it('con dos móviles, el del permiso viejo ni lee ni retira el nuevo', async () => {
    const s = montar();
    const viejo = (await s.conectar('ana')).conexion.permiso;
    const nuevo = (await s.conectar('ana')).conexion.permiso;
    const pedido = { cuentas: ['uno-nomina'], desde: DESDE };
    await expect(s.pide('ana', 'movimientos', { ...pedido, permiso: viejo })).rejects.toThrow('caducado');
    await s.pide('ana', 'desconectar', { permiso: viejo });
    expect(s.permisos.get('ana')!.permiso).toBe(nuevo);
    await expect(s.pide('ana', 'movimientos', { ...pedido, permiso: nuevo })).resolves.toBeTruthy();
  });

  it('un permiso dado y sin usar se puede ver, retomar y retirar', async () => {
    const s = montar();
    expect(await s.pide('ana', 'estado')).toEqual({ conexion: null });
    const { conexion } = await s.conectar('ana');
    expect(await s.pide('ana', 'estado')).toEqual({ conexion });
    expect(await s.pide('bruno', 'estado')).toEqual({ conexion: null });
    await s.pide('ana', 'desconectar');
    expect(await s.pide('ana', 'estado')).toEqual({ conexion: null });
  });

  it('una fecha imposible no se salta el límite, y dos movimientos no comparten id', async () => {
    const s = montar({
      movimientos: async () => [{ id: 'x', fecha: '2027-01-02', concepto: 'A', centimos: -1, divisa: 'EUR' }],
    });
    await s.conectar('ana');
    await expect(s.pide('ana', 'movimientos', { cuentas: ['uno-nomina'], desde: '2020-99-99' })).rejects.toThrow(
      'peticion',
    );
    await expect(s.pide('ana', 'movimientos', { cuentas: ['uno-nomina', 'uno-comun'], desde: DESDE })).rejects.toThrow(
      'proveedor',
    );
  });

  it('la lista de bancos se pide una vez, no una por persona', async () => {
    let n = 0;
    const s = montar({ bancos: async () => (n++, [{ id: 'uno', nombre: 'Uno' }]) });
    await s.pide('ana', 'bancos');
    await s.pide('bruno', 'bancos');
    await s.ir('ana');
    expect(n).toBe(1);
  });
});

describe('la vuelta desde el banco', () => {
  it('lleva a donde se empezó', async () => {
    const s = montar();
    expect((await s.ir('ana', 'app')).vuelta).toMatch(/^easycounts:\/\/movimientos\/vuelta\?estado=/);
    expect((await s.ir('ana', 'web')).vuelta).toMatch(/^https:\/\/web\.test\/movimientos\/vuelta\?estado=/);
  });
  it('un estado desconocido no arrastra nada, y cancelar en el banco se dice', async () => {
    const s = montar();
    expect(await volver(new URLSearchParams({ state: 'otro', code: 'robado' }), s.h)).toBe(
      'https://web.test/movimientos/vuelta?fallo=caducado',
    );
    const { url } = await s.pide('ana', 'empezar', { banco: 'uno', destino: 'app' });
    const state = new URL(url).searchParams.get('state')!;
    expect(await volver(new URLSearchParams({ state, error: 'access_denied' }), s.h)).toContain('fallo=cancelado');
  });
});

it('el banco simulado no existe si nadie lo pide a propósito', () => {
  expect(buscarProveedor('simulado', () => undefined)).toBeNull();
  expect(buscarProveedor('simulado', () => 'si')?.id).toBe('simulado');
  expect(buscarProveedor('otro', () => 'si')).toBeNull();
});
