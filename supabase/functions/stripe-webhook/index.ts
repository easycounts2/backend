// Stripe (web) → pase de grupo. Sin desplegar: necesita STRIPE_SECRET_KEY y STRIPE_WEBHOOK_SECRET
// como secretos de Supabase (los pone Sergio; nunca en el repo).
// El Checkout se crea con client_reference_id = id del grupo y metadata.user_id = quien paga.
// Sin probar: revisa los campos de la factura con el modo de pruebas de Stripe antes de desplegar.
import Stripe from 'npm:stripe@^18';
import { createClient } from 'npm:@supabase/supabase-js@^2';

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!);
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

Deno.serve(async (req) => {
  const signature = req.headers.get('stripe-signature');
  if (!signature) return new Response('Falta la firma', { status: 400 });
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      await req.text(),
      signature,
      Deno.env.get('STRIPE_WEBHOOK_SECRET')!,
    );
  } catch {
    return new Response('Firma no válida', { status: 400 });
  }

  // Un pago de prueba no cuesta dinero: no da el pase en producción.
  if (!event.livemode && Deno.env.get('COBRO_CON_PRUEBAS') !== 'si') return new Response('De prueba', { status: 200 });

  if (event.type === 'invoice.paid') {
    const invoice = event.data.object as Stripe.Invoice;
    const line = invoice.lines.data[0];
    const meta = invoice.parent?.subscription_details?.metadata ?? {};
    const group = meta.group_id;
    if (!group || !line) return new Response('Sin grupo', { status: 200 });
    const { error } = await db.rpc('registrar_compra', {
      p_group: group,
      p_user: meta.user_id ?? null,
      p_until: new Date(line.period.end * 1000).toISOString(),
      p_source: 'stripe',
      p_product: line.pricing?.price_details?.price ?? 'stripe',
    });
    if (error) {
      console.error('registrar_compra', error.code);
      return new Response('No se ha podido apuntar', { status: 500 });
    }
  }
  return new Response('ok');
});
