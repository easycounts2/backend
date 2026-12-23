// Vacía la bandeja de salida: avisos push, borrado de archivos y revisión de recibos. SIN DESPLEGAR.
// La llama una tarea programada cada minuto con «Authorization: Bearer <BANDEJA_SECRETO>». Pasos en docs/OPERACION.md.
// Secretos (los pone Sergio en Supabase, nunca en el repo): BANDEJA_SECRETO (al azar, 32 caracteres o más) y
// EXPO_ACCESS_TOKEN. Responde 503 si public.salud() dice que algo va mal: así un vigilante externo puede avisar.
// Falta por comprobar con un móvil real: la respuesta de Expo.
import { createClient } from 'npm:@supabase/supabase-js@^2';

import { type Aviso, type Encargo, procesar } from './nucleo.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const secreto = Deno.env.get('BANDEJA_SECRETO') ?? '';

async function igual(a: string, b: string) {
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = [await h(a), await h(b)];
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
}

const bien = <T>(r: { data: T; error: unknown }) => {
  if (r.error) throw new Error('supabase');
  return r.data;
};

async function empujar(avisos: Aviso[]) {
  const r = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('EXPO_ACCESS_TOKEN')}` },
    body: JSON.stringify(avisos),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`http_${r.status}`);
  const { data } = (await r.json()) as { data: { status: string; details?: { error?: string } }[] };
  return avisos.map((_, i) => (data[i]?.status === 'ok' ? null : (data[i]?.details?.error ?? 'expo')));
}

Deno.serve(async (req) => {
  if (secreto.length < 32 || !(await igual(req.headers.get('authorization') ?? '', `Bearer ${secreto}`))) {
    return new Response('No autorizado', { status: 401 });
  }
  const hecho = await procesar({
    tomar: async () => bien(await db.rpc('bandeja_tomar', { p_max: 20 })) as Encargo[],
    cerrar: async (e, ok, error, muertos) => {
      bien(
        await db.rpc('bandeja_cerrar', {
          p_id: e.id,
          p_intento: e.intento,
          p_ok: ok,
          p_error: error ?? null,
          p_tokens_muertos: muertos?.length ? muertos : null,
        }),
      );
    },
    empujar,
    borrar: async (bucket, path) => void bien(await db.storage.from(bucket).remove([path])),
    leer: async (bucket, path) => {
      const r = await db.storage.from(bucket).download(path);
      if (r.error) {
        if ((r.error as { status?: number }).status === 404) return null;
        throw new Error('descarga');
      }
      return new Uint8Array(await r.data.slice(0, 16).arrayBuffer());
    },
    retirarRecibo: async (path) => void bien(await db.rpc('bandeja_retirar_recibo', { p_path: path })),
  });
  const salud = bien(await db.rpc('salud')) as { bien: boolean };
  return Response.json({ ...hecho, bien: salud.bien }, { status: salud.bien ? 200 : 503 });
});
