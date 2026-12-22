// RevenueCat (App Store y Google Play) → pase de grupo. Sin desplegar: necesita REVENUECAT_WEBHOOK_AUTH
// como secreto de Supabase (el mismo valor que se pone en RevenueCat › Integrations › Webhooks).
// La app compra con app_user_id = id de la persona y el atributo «group_id» = grupo que se paga.
import { createClient } from 'npm:@supabase/supabase-js@^2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const PAID = new Set(['INITIAL_PURCHASE', 'RENEWAL', 'PRODUCT_CHANGE', 'UNCANCELLATION']);

Deno.serve(async (req) => {
  if (req.headers.get('authorization') !== `Bearer ${Deno.env.get('REVENUECAT_WEBHOOK_AUTH')}`) {
    return new Response('No autorizado', { status: 401 });
  }
  const { event } = await req.json();
  if (!PAID.has(event?.type)) return new Response('ok');
  const group = event.subscriber_attributes?.group_id?.value;
  if (!group || !event.expiration_at_ms) return new Response('Sin grupo', { status: 200 });
  const { error } = await db.rpc('registrar_compra', {
    p_group: group,
    p_user: event.app_user_id ?? null,
    p_until: new Date(event.expiration_at_ms).toISOString(),
    p_source: 'store',
    p_product: event.product_id ?? 'store',
  });
  if (error) return new Response(error.message, { status: 500 });
  return new Response('ok');
});
