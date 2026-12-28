/**
 * Banco conectado, sin nada de Deno ni de red para poder probarlo (src/features/bank/__tests__/servidor.test.ts).
 *
 * Lo que entra y sale del banco pasa por aquí y no se guarda: ni movimientos, ni saldos, ni cuentas. Solo queda
 * el permiso, cifrado. Un proveedor nuevo es un archivo que cumple `Proveedor`: ver docs/BANCO_ENLAZAR.md.
 */
export interface Banco {
  id: string;
  nombre: string;
}

export interface Cuenta {
  id: string;
  nombre: string;
  /** Solo los 4 últimos. El IBAN completo no sale de la función. */
  ultimos4: string;
  divisa: string;
}

export interface Movimiento {
  /** El mismo movimiento, siempre el mismo id, también tras renovar, y distinto en cada cuenta: evita apuntar dos veces un gasto. */
  id: string;
  /** Fecha contable, AAAA-MM-DD. */
  fecha: string;
  concepto: string;
  /** Céntimos enteros. Negativo = cargo. */
  centimos: number;
  divisa: string;
}

export interface Proveedor {
  id: string;
  bancos(): Promise<Banco[]>;
  /** La página del banco donde la persona da permiso. Al acabar vuelve a `vuelta` con `state` y `code`. */
  empezar(i: { banco: string; estado: string; vuelta: string }): Promise<{ url: string }>;
  terminar(i: { banco: string; codigo: string }): Promise<{ sesion: string; cuentas: Cuenta[]; caduca: string }>;
  /** Solo movimientos ya contabilizados. */
  movimientos(i: { sesion: string; cuenta: string; desde: string }): Promise<Movimiento[]>;
  /** Retirar algo que el banco ya había retirado cuenta como hecho. Solo falla si puede seguir en vigor. */
  revocar(sesion: string): Promise<void>;
}

/** Lo único que se le dice a la app cuando algo va mal. El detalle puede llevar datos del banco: no sale. */
export type Codigo =
  | 'apagado'
  | 'peticion'
  | 'sin_permiso'
  /** Ningún grupo de la persona tiene pase ni prueba. */
  | 'sin_pase'
  | 'caducado'
  /** Demasiados intentos hoy; `semana`, las lecturas de los últimos siete días. */
  | 'demasiadas'
  | 'semana'
  | 'proveedor';
export class Fallo extends Error {
  codigo: Codigo;
  constructor(codigo: Codigo) {
    super(codigo);
    this.codigo = codigo;
  }
}
export const ESTADO_HTTP: Record<Codigo, number> = {
  peticion: 400,
  sin_pase: 402,
  sin_permiso: 403,
  caducado: 410,
  demasiadas: 429,
  semana: 429,
  proveedor: 502,
  apagado: 503,
};

export interface Almacen {
  ajustes(): Promise<{ encendido: boolean; proveedor: string | null }>;
  empezar(i: {
    usuario: string;
    estado: string;
    banco: string;
    nombre: string;
    destino: 'app' | 'web';
  }): Promise<'bien' | 'apagado' | 'demasiadas' | 'sin_permiso' | 'sin_pase'>;
  destino(estado: string): Promise<'app' | 'web' | null>;
  canjear(usuario: string, estado: string): Promise<{ proveedor: string; banco: string; nombre: string } | null>;
  guardar(i: {
    usuario: string;
    permiso: string;
    proveedor: string;
    nombre: string;
    sobre: string;
    caduca: string;
  }): Promise<void>;
  leer(
    usuario: string,
  ): Promise<{ permiso: string; proveedor: string; nombre: string; sobre: string; caduca: string } | null>;
  pedirLectura(usuario: string): Promise<'bien' | 'sin_pase' | 'demasiadas' | 'semana'>;
  /** El banco ha fallado: esa lectura no cuenta para la semana. */
  devolverLectura(usuario: string): Promise<void>;
  borrar(usuario: string, permiso: string): Promise<void>;
}

export interface Manos {
  almacen: Almacen;
  proveedor(id: string | null): Proveedor | null;
  /** 32 bytes en base64 (secreto BANCO_CLAVE). */
  clave: string;
  /** La dirección pública de esta función: es la que se registra en el proveedor. */
  vuelta: string;
  web: string;
  ahora(): Date;
}

// ---------- Importes ----------

/**
 * «-12.34» → -1234, sin pasar por decimales. Los proveedores dan texto con punto. Lo que no se entiende es un
 * fallo, no un cero: un importe adivinado acaba en la cuenta de otra persona.
 */
export function aCentimos(texto: string): number {
  const m = /^([+-]?)(\d{1,12})(?:\.(\d+))?$/.exec(texto.trim());
  const decimales = m?.[3] ?? '';
  if (!m || /[1-9]/.test(decimales.slice(2))) throw new Fallo('proveedor');
  const n = Number(m[2]) * 100 + Number(decimales.slice(0, 2).padEnd(2, '0'));
  return m[1] === '-' && n ? -n : n;
}

// ---------- Cifrado (AES-256-GCM) ----------

const aB64 = (b: Uint8Array) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join(''));
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const texto = (s: string) => new Uint8Array(new TextEncoder().encode(s));

async function llave(clave: string) {
  const bytes = deB64(clave);
  if (bytes.length !== 32) throw new Error('BANCO_CLAVE tiene que ser de 32 bytes en base64');
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** Va atado a su dueño: el sobre de una persona copiado en la fila de otra no se abre. */
export async function cifrar(clave: string, usuario: string, dato: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: texto(usuario) },
    await llave(clave),
    texto(JSON.stringify(dato)),
  );
  return `1.${aB64(iv)}.${aB64(new Uint8Array(c))}`;
}

export async function descifrar<T>(clave: string, usuario: string, sobre: string): Promise<T> {
  const [version, iv, c] = sobre.split('.');
  if (version !== '1') throw new Error('sobre desconocido');
  const claro = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: deB64(iv), additionalData: texto(usuario) },
    await llave(clave),
    deB64(c),
  );
  return JSON.parse(new TextDecoder().decode(claro)) as T;
}

export async function huella(s: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', texto(s)));
  return Array.from(h, (b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- Peticiones de la app ----------

type Permiso = { sesion: string; cuentas: Cuenta[] };
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
/** Cuánto hacia atrás se puede pedir. La app usa 60 días. */
const DIAS = 90;
/** La lista de bancos cambia poco: una llamada por hora, no una por persona. */
const LISTA_MS = 60 * 60 * 1000;
const listas = new WeakMap<Proveedor, { a: number; bancos: Banco[] }>();

/** Lo que falle del proveedor sale como «proveedor», sin su mensaje. */
async function pedir<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    throw e instanceof Fallo ? e : new Fallo('proveedor');
  }
}

const cadena = (v: unknown, max: number) => {
  if (typeof v !== 'string' || !v || v.length > max) throw new Fallo('peticion');
  return v;
};

function movimientoValido(m: Movimiento) {
  return (
    Boolean(m.id) &&
    FECHA.test(m.fecha) &&
    Number.isSafeInteger(m.centimos) &&
    /^[A-Z]{3}$/.test(m.divisa) &&
    typeof m.concepto === 'string'
  );
}

export async function atender(usuario: string, cuerpo: Record<string, unknown>, h: Manos): Promise<unknown> {
  const { almacen } = h;
  const accion = cuerpo.accion;

  /** Abre un permiso guardado. Null si ya no se puede: se perdió la clave o se quitó el proveedor. */
  async function abrir(c: { proveedor: string; sobre: string }) {
    const p = h.proveedor(c.proveedor);
    const dentro = await descifrar<Permiso>(h.clave, usuario, c.sobre).catch(() => null);
    return p && dentro ? { p, dentro } : null;
  }
  const vigente = (c: { caduca: string }) => new Date(c.caduca) > h.ahora();

  // Desconectar funciona siempre: también apagado, caducado, sin la clave o sin el proveedor.
  if (accion === 'desconectar') {
    const c = await almacen.leer(usuario);
    // Otro móvil ha conectado después: ese permiso no es el que se quiere retirar.
    if (!c || (cuerpo.permiso && cuerpo.permiso !== c.permiso)) return { confirmado: true };
    let confirmado = true;
    if (vigente(c)) {
      const a = await abrir(c);
      // Si el proveedor falla, no se borra ni se dice que está hecho: se puede reintentar.
      if (a) await pedir(() => a.p.revocar(a.dentro.sesion));
      else confirmado = false;
    }
    await almacen.borrar(usuario, c.permiso);
    return { confirmado };
  }

  const ajustes = await almacen.ajustes();
  const p = ajustes.encendido ? h.proveedor(ajustes.proveedor) : null;
  if (!p) throw new Fallo('apagado');

  async function bancos() {
    const ya = listas.get(p!);
    if (ya && h.ahora().getTime() - ya.a < LISTA_MS) return ya.bancos;
    const lista = await pedir(() => p!.bancos());
    listas.set(p!, { a: h.ahora().getTime(), bancos: lista });
    return lista;
  }
  if (accion === 'bancos') return { bancos: await bancos() };

  // Lo que ya está autorizado, para seguir desde otro móvil o si se cerró la app antes de elegir cuentas.
  if (accion === 'estado') {
    const c = await almacen.leer(usuario);
    const a = c && vigente(c) ? await abrir(c) : null;
    return {
      conexion: c && a ? { permiso: c.permiso, banco: c.nombre, caduca: c.caduca, cuentas: a.dentro.cuentas } : null,
    };
  }

  if (accion === 'empezar') {
    const banco = cadena(cuerpo.banco, 120);
    const destino = cuerpo.destino === 'web' ? 'web' : 'app';
    // El nombre sale de la lista del proveedor, no de lo que mande la app.
    const elegido = (await bancos()).find((b) => b.id === banco);
    if (!elegido) throw new Fallo('peticion');
    const estado = aB64(crypto.getRandomValues(new Uint8Array(32)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const ida = { usuario, estado: await huella(estado), banco, nombre: elegido.nombre, destino } as const;
    const abierto = await almacen.empezar(ida);
    if (abierto !== 'bien') throw new Fallo(abierto);
    const { url } = await pedir(() => p.empezar({ banco, estado, vuelta: h.vuelta }));
    if (!url.startsWith('https://')) throw new Fallo('proveedor');
    return { url };
  }

  if (accion === 'terminar') {
    const estado = cadena(cuerpo.estado, 200);
    const codigo = cadena(cuerpo.codigo, 4000);
    const ida = await almacen.canjear(usuario, await huella(estado));
    if (!ida) throw new Fallo('sin_permiso');
    if (ida.proveedor !== p.id) throw new Fallo('caducado');
    const c = await almacen.leer(usuario);
    const anterior = c && vigente(c) ? await abrir(c) : null;
    const r = await pedir(() => p.terminar({ banco: ida.banco, codigo }));
    if (!r.cuentas.length || !vigente(r)) throw new Fallo('proveedor');
    const dentro: Permiso = {
      sesion: r.sesion,
      cuentas: r.cuentas.map((x) => ({ ...x, ultimos4: x.ultimos4.slice(-4) })),
    };
    const conexion = {
      permiso: crypto.randomUUID() as string,
      banco: ida.nombre,
      caduca: r.caduca,
      cuentas: dentro.cuentas,
    };
    await almacen.guardar({
      usuario,
      permiso: conexion.permiso,
      proveedor: p.id,
      nombre: ida.nombre,
      sobre: await cifrar(h.clave, usuario, dentro),
      caduca: r.caduca,
    });
    // El permiso viejo ya no hace falta. Hay proveedores que renuevan la misma sesión: esa no se toca.
    if (anterior && anterior.dentro.sesion !== r.sesion)
      await anterior.p.revocar(anterior.dentro.sesion).catch(() => undefined);
    return { conexion };
  }

  if (accion === 'movimientos') {
    const cuentas = cuerpo.cuentas;
    const desde = cadena(cuerpo.desde, 10);
    if (!Array.isArray(cuentas) || !cuentas.length || cuentas.length > 20 || !FECHA.test(desde))
      throw new Fallo('peticion');
    // Una fecha imposible da NaN, que no es ni mayor ni menor: por eso se pregunta si cabe.
    if (!(h.ahora().getTime() - Date.parse(desde) <= (DIAS + 1) * 86400000)) throw new Fallo('peticion');
    const c = await almacen.leer(usuario);
    if (!c || !vigente(c) || cuerpo.permiso !== c.permiso) throw new Fallo('caducado');
    const a = await abrir(c);
    if (!a) throw new Fallo('caducado');
    if (cuentas.some((id) => !a.dentro.cuentas.some((x) => x.id === id))) throw new Fallo('sin_permiso');
    const cabe = await almacen.pedirLectura(usuario);
    if (cabe !== 'bien') throw new Fallo(cabe);
    const porCuenta = await pedir(() =>
      Promise.all(
        [...new Set(cuentas as string[])].map(async (cuenta) =>
          (await a.p.movimientos({ sesion: a.dentro.sesion, cuenta, desde })).map((m) => ({ ...m, cuenta })),
        ),
      ),
    ).catch(async (e) => {
      await almacen.devolverLectura(usuario).catch(() => undefined);
      throw e;
    });
    const todos = porCuenta.flat();
    // Uno que no se entiende para la lectura entera: una lista a medias engaña.
    if (!todos.every(movimientoValido) || new Set(todos.map((m) => m.id)).size !== todos.length)
      throw new Fallo('proveedor');
    return { movimientos: todos.filter((m) => m.fecha >= desde).sort((a, b) => b.fecha.localeCompare(a.fecha)) };
  }

  throw new Fallo('peticion');
}

/**
 * La vuelta del banco. Es pública y no conecta nada: solo devuelve a la persona a donde empezó. Quien conecta es la
 * app, con su sesión. Un estado que no se conoce va a la web, sin arrastrar lo que traiga.
 */
export async function volver(params: URLSearchParams, h: Manos): Promise<string> {
  const estado = params.get('state') ?? '';
  const destino = estado ? await h.almacen.destino(await huella(estado)) : null;
  const q = new URLSearchParams();
  if (!destino) q.set('fallo', 'caducado');
  else {
    q.set('estado', estado);
    const codigo = params.get('code');
    if (codigo) q.set('codigo', codigo);
    else q.set('fallo', 'cancelado');
  }
  const base = destino === 'app' ? 'easycounts://' : `${h.web.replace(/\/$/, '')}/`;
  return `${base}movimientos/vuelta?${q}`;
}
