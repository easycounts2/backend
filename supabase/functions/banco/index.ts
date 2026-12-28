// Banco conectado. SIN DESPLEGAR y apagado (private.bank_settings). Pasos en docs/BANCO_ENLAZAR.md.
// POST: la app, con la sesión de la persona. GET: la vuelta desde la web del banco, sin sesión.
// Secretos (los pone Sergio en Supabase, nunca en el repo): BANCO_CLAVE (32 bytes en base64), BANCO_WEB_URL y los del
// proveedor. Los errores se responden con un código: el detalle puede llevar datos del banco y no se escribe en el registro.
import { createClient } from 'npm:@supabase/supabase-js@^2';

import { atender, type Codigo, ESTADO_HTTP, Fallo, type Manos, volver } from './nucleo.ts';
import { buscarProveedor } from './proveedores/index.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

// deno-lint-ignore no-explicit-any
async function rpc(fn: string, args: Record<string, unknown> = {}): Promise<any> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error('supabase');
  return data;
}

// Uno solo mientras viva la función: así la lista de bancos se guarda entre llamadas.
const vistos = new Map<string | null, ReturnType<typeof buscarProveedor>>();

const manos: Manos = {
  clave: Deno.env.get('BANCO_CLAVE') ?? '',
  vuelta: `${url}/functions/v1/banco`,
  web: Deno.env.get('BANCO_WEB_URL') ?? 'https://easycounts-web.vercel.app',
  ahora: () => new Date(),
  proveedor: (id) => {
    if (!vistos.has(id))
      vistos.set(
        id,
        buscarProveedor(id, (n) => Deno.env.get(n)),
      );
    return vistos.get(id) ?? null;
  },
  almacen: {
    ajustes: async () => (await rpc('banco_ajustes'))[0],
    empezar: (i) =>
      rpc('banco_empezar', {
        p_user: i.usuario,
        p_estado: i.estado,
        p_banco: i.banco,
        p_nombre: i.nombre,
        p_destino: i.destino,
      }),
    destino: (estado) => rpc('banco_destino', { p_estado: estado }),
    canjear: async (usuario, estado) => (await rpc('banco_canjear', { p_user: usuario, p_estado: estado }))[0] ?? null,
    guardar: (i) =>
      rpc('banco_guardar', {
        p_user: i.usuario,
        p_permiso: i.permiso,
        p_proveedor: i.proveedor,
        p_nombre: i.nombre,
        p_sobre: i.sobre,
        p_caduca: i.caduca,
      }),
    leer: async (usuario) => (await rpc('banco_leer', { p_user: usuario }))[0] ?? null,
    pedirLectura: (usuario) => rpc('banco_pedir_lectura', { p_user: usuario }),
    devolverLectura: (usuario) => rpc('banco_devolver_lectura', { p_user: usuario }),
    borrar: (usuario, permiso) => rpc('banco_borrar', { p_user: usuario, p_permiso: permiso }),
  },
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const fallo = (codigo: Codigo) => Response.json({ fallo: codigo }, { status: ESTADO_HTTP[codigo], headers: CORS });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  try {
    if (req.method === 'GET') {
      const a = await volver(new URL(req.url).searchParams, manos);
      return new Response(null, {
        status: 302,
        headers: { Location: a, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
      });
    }
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
    const { data } = await db.auth.getUser(token);
    // Sin cuenta propia no hay banco: un invitado puede perder su sesión y con ella el modo de desconectarlo.
    if (!data.user || data.user.is_anonymous) return fallo('sin_permiso');
    const cuerpo = await req.json().catch(() => ({}));
    return Response.json(await atender(data.user.id, cuerpo ?? {}, manos), { headers: CORS });
  } catch (e) {
    const codigo: Codigo = e instanceof Fallo ? e.codigo : 'proveedor';
    console.error(`banco: ${codigo}`);
    return fallo(codigo);
  }
});
