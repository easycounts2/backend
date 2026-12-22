# Decisiones

Cada decisión con su fecha y quién la tomó. Si una nueva contradice a otra, manda la más reciente y se marca la antigua como sustituida.

## Producto y técnica (21/12/2026)

- **Expo (iOS, Android y web)** en vez de solo PWA: el proyecto ya lo usaba y Sergio lo confirmó (21/12). El prompt lo permite.
- **Backend real:** Supabase (UE, Irlanda). Toda escritura de gastos, pagos y aprobaciones va por funciones del servidor; las tablas son de solo lectura para la app.
- **Marca visible:** «easycounts» en minúsculas; eslogan «Tus cuentas, claras. Sin discutir.».
- `groups.requires_approval` = los extraordinarios necesitan preaprobación. La aceptación de cada gasto es la regla por defecto y se quita con `groups.auto_accept` (visible en ajustes del grupo).
- Aprueban las personas implicadas con cuenta que no son observadoras. Un miembro sin cuenta no bloquea.
- Una preaprobación la decide una persona distinta de quien la pide.
- Pagos: el máximo es el menor entre lo que debe quien paga y lo que le deben a quien cobra.
- **Liquidación:** registro del pago; la app no inicia pagos. Bizum no tiene enlace público para pagar, así que se ofrecen importe y concepto para copiar en la app del banco.
- **Banco:** solo capa intercambiable y modo demo identificado. Nada real sin permiso expreso.

## Lanzamiento y negocio (22/12/2026, Sergio)

- **Fecha de lanzamiento:** 30/01/2027. Funcionalidades congeladas el 25/01.
- **Monetización** (aprobada por Sergio, falta Jorge): núcleo gratis; pase de grupo 4,99 €/mes o 39,99 €/año por grupo; 30 días de prueba sin tarjeta; beta con 3 meses gratis; referidos con 1 mes por grupo activado. RevenueCat en tiendas y Stripe en la web. El cobro está apagado con un interruptor (`billing_config`).
- **Banco real fuera del lanzamiento:** lista de espera y comparativo de agregadores AISP (docs/BANCO_AGREGADORES.md).
- **Diseño «Objeto vivo»:** el círculo partido es la interfaz (DISENO.md §8). Lema: «Tus cuentas, claras. Sin discutir.».
- **Lectura de tickets en el móvil**, sin enviar fotos a terceros.
- **Versión para el móvil mientras no hay EAS:** la web instalable en la pantalla de inicio (PWA), desde https://easycounts-web.vercel.app.

## Forma de trabajar (22/12/2026 10:49 UTC, instrucciones del proyecto)

- Nada se publica ni se despliega a producción sin el OK expreso de Sergio. Fusionar en `main` despliega la web en Vercel, así que también lo necesita.
- Se trabaja en ramas separadas.
- No se afirma nada que no se haya ejecutado. Lo verificado queda en QA.md.
- PROGRESS.md, DECISIONS.md, DISENO.md y QA.md viven en la raíz del repositorio.
- Sustituye al OK por adelantado del 22/12 para fusionar y desplegar.

## Película de introducción (22/12/2026)

- **Una sola versión: la del PR 20 con la pantalla de llegada del PR 21** (Sergio, 22/12 13:38). El PR 21 se cierra sin fusionar.
- **«Crear mi primer grupo» sustituye a las tres preguntas como primer destino.** Revertir: `router.push` de `(tabs)/index.tsx`.
- **El cierre se rehace en nativo:** los últimos fotogramas del original traen defectos (DISENO.md §9).
- **Quién la ve:** cuentas de menos de 7 días, una vez por dispositivo. No la ven solas las personas invitadas ni quien llega por una invitación.

## Auditoría del alta y la invitación (22/12/2026)

- **«Estáis al día.» se queda al final de la película.** Allí es una promesa: cierra la historia que acaban de contar los planos anteriores (compartir, aprobar, encajar). Tras crear el grupo sería falso: aún no hay cuentas.
- **Métricas antes de preguntar:** los eventos de la sesión esperan en memoria. Si la persona acepta, entran en la cola; si dice que no o cierra, desaparecen. Nada se guarda ni se envía antes. El texto de privacidad lo dice. No se ha subido `CONSENT_VERSION` (obligaría a todo el mundo a aceptar otra vez): si se considera un cambio de fondo, es una línea en `src/lib/legal.ts`.
- **Aprobar entradas:** activado por defecto en coparentalidad, opcional en el resto. Pedir entrar gasta un uso del enlace aunque se rechace. Con aprobación no se enseñan los nombres de los miembros sin cuenta: quién es cada cual lo dice quien administra. Los enlaces ya creados siguen igual.
- **Sin acceso a la agenda:** el menú de compartir del sistema ya ofrece los contactos sin pedir ese permiso.
- **Passkeys, aplazadas:** la librería de Supabase ya las tiene, pero hay que activarlas en el proyecto y fijar el dominio definitivo. No se enseña un botón que no funciona.
- **Al revés que la auditoría:** no se cambia el verde del kit (Pino) por #173B33, ni el símbolo tumbado del icono. Son decisiones de marca de Sergio.

## Formatos en inglés (22/12/2026)

- **Inglés británico (`en-GB`), no estadounidense.** Mantiene día/mes/año, el orden que ya piden los campos de fecha. Con mes/día, un 03/04 cambiaría de significado entre dos personas del mismo grupo.
- **Lo ambiguo se rechaza, no se adivina.** «1,234» es mil doscientos treinta y cuatro en inglés y se rechaza en español; «12.345», al revés. «12.50» y «12,50» valen en los dos.
- **CSV según el idioma:** «;» y coma decimal en español, «,» y punto en inglés. El importador lee los dos.
- **El importe para pegar en el banco sigue con coma**, porque Bizum y los bancos españoles lo esperan así.
