# Monetización: pase de grupo

Decidido por Sergio el 22/12/2026 (falta que lo valide Jorge). Todo es configurable sin publicar otra versión.

## Cómo funciona

| | |
| --- | --- |
| Interruptor | `billing_config.enabled`. **Apagado por defecto: todo gratis para todos.** |
| Precio | Por grupo: 4,99 €/mes o 39,99 €/año (`monthly_cents`, `yearly_cents`). Paga una persona; todo el grupo es Premium. |
| Gratis siempre | Grupos, gastos a mano, invitados sin cuenta, liquidar, resumen del mes y del año para compartir. |
| Premium | Banco conectado, recibos, aprobación previa avanzada (Reglas), informes y exportación de coparentalidad (Informe), estadísticas. |
| Cuándo se enseña | En el grupo, al final y solo si alguien ya ha aceptado un gasto (`offersPass`). Durante la prueba, en los últimos 7 días. Nunca a quien paga, ni entre dos casas con un gasto en desacuerdo o rechazado. |
| Prueba | 30 días sin tarjeta al crear tu primer grupo (`trial_days`). Al acabar vuelve a gratis y no se pierde nada. |
| Beta | Con `beta_open = true`, cada grupo nuevo tiene 90 días (`beta_days`). |
| Referidos | Cada persona tiene un código. Un grupo creado con él se «activa» con 2 personas con cuenta y 1 gasto aceptado: quien invitó gana 30 días (`referral_days`) que aplica al grupo que elija. Una sola vez por grupo; tu propio código no vale. |

La regla de verdad está en el servidor: `public.es_premium(grupo)`. La app solo decide qué enseñar.
Las pantallas Premium muestran una tarjeta que explica la función y lleva al pase; nunca esconden datos ya guardados.

Cambiar precios o encender (SQL de Supabase, lo hace Sergio):
```sql
update public.billing_config set monthly_cents = 499, yearly_cents = 3999, enabled = true;
update public.billing_config set beta_open = true;  -- durante la beta
```

## Cobro

- **Tiendas (iPhone y Android): RevenueCat.** La compra se hace con `app_user_id` = id de la persona y el atributo `group_id`. El webhook `supabase/functions/revenuecat-webhook` llama a `registrar_compra`.
- **Web: Stripe Checkout.** `client_reference_id` y `metadata.group_id` = grupo, `metadata.user_id` = quien paga. El webhook `supabase/functions/stripe-webhook` (sin probar) llama a `registrar_compra`.
- `registrar_compra` solo la puede ejecutar el servidor (`service_role`). Nadie puede darse Premium desde la app.
- Botón «Activar el pase»: desactivado con «Los pagos se activan con el lanzamiento» hasta integrar el SDK de RevenueCat (`react-native-purchases`, necesita compilación EAS) y el enlace de Stripe.

## Credenciales que faltan (las crea Sergio; nunca en el chat ni en el repo)

| Dónde | Qué | Para |
| --- | --- | --- |
| App Store Connect | Acuerdo de apps de pago, datos bancarios y fiscales; 2 suscripciones (mensual y anual) en un grupo de suscripción | Vender en iPhone |
| Google Play Console | Cuenta de pagos; 2 suscripciones | Vender en Android |
| RevenueCat | Proyecto; clave pública de iOS y de Android (van en la app como `EXPO_PUBLIC_REVENUECAT_IOS_KEY` / `_ANDROID_KEY`, no son secretas); clave compartida de App Store; cuenta de servicio de Google Play; «entitlement» `group_pass` con los 2 productos | Compras en tiendas |
| Supabase › Edge Functions › Secrets | `REVENUECAT_WEBHOOK_AUTH`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Webhooks |
| Stripe | Cuenta verificada (empresa, IBAN), 2 precios, webhook a la función con el evento `invoice.paid` | Vender en la web |

Costes: RevenueCat gratis hasta 2.500 $ de ingresos al mes; tiendas 15 % (programa de pequeñas empresas); Stripe 1,5 % + 0,25 € por pago europeo. Cifras a confirmar en sus webs antes de activar.

## Compras de prueba y devoluciones

- Los dos avisos de cobro rechazan las compras de prueba (`SANDBOX`, `livemode: false`): si no, cualquiera con una cuenta
  de pruebas tendría el pase gratis. Para probarlos fuera de producción, `COBRO_CON_PRUEBAS=si` como secreto.
- `REVENUECAT_WEBHOOK_AUTH` necesita 24 caracteres o más. Sin él, el aviso responde 401 a todo.
- **Falta, y bloquea encender el cobro:** una devolución no quita el pase. RevenueCat la envía como `CANCELLATION` con
  `cancel_reason: CUSTOMER_SUPPORT`; `registrar_compra` solo sabe alargar. Pide una migración.
- **Falta:** avisar antes de cobrar tras la prueba. No se promete en pantalla hasta que salgan los avisos (`bandeja`).
- La pantalla del pase no enseña el banco (`INCLUDED_NOW`) ni un botón de pagar mientras no se pueda pagar.

## Pendiente

- Aplicar la migración `20261222073942_monetizacion` en Supabase (OK de Sergio).
- Integrar RevenueCat en la app y Stripe Checkout en la web cuando existan las cuentas.
- Recibos aún no tiene la tarjeta Premium (sí Estadísticas, Informe y Reglas).
- Que Jorge valide precios y condiciones.
