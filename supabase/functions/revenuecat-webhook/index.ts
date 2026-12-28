// RevenueCat (App Store y Google Play) → pase de grupo. Sin desplegar: necesita REVENUECAT_WEBHOOK_AUTH
// como secreto de Supabase, de 24 caracteres o más (el mismo valor que en RevenueCat › Integrations › Webhooks).
// La app compra con app_user_id = id de la persona y el atributo «group_id» = grupo que se paga.
// COBRO_CON_PRUEBAS=si acepta compras de prueba de las tiendas: solo en un proyecto que no sea producción.
import { createClient } from 'npm:@supabase/supabase-js@^2';

import { autorizado, compraDeTienda } from '../_cobro/nucleo.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

Deno.serve(async (req) => {
  if (!autorizado(req.headers.get('authorization'), Deno.env.get('REVENUECAT_WEBHOOK_AUTH'))) {
    return new Response('No autorizado', { status: 401 });
  }
  const cuerpo = await req.json().catch(() => null);
  const compra = compraDeTienda(cuerpo?.event, Deno.env.get('COBRO_CON_PRUEBAS') === 'si');
  if (!compra) return new Response('Sin compra que apuntar', { status: 200 });
  const { error } = await db.rpc('registrar_compra', compra);
  if (error) {
    console.error('registrar_compra', error.code);
    return new Response('No se ha podido apuntar', { status: 500 });
  }
  return new Response('ok');
});
