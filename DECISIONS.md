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

## Entrada con la película (22/12/2026)

- **La película no se toca, solo se recorta.** El original lleva «Hola, Sergio.» quemado hasta el segundo 2,3. `scripts/pelicula/preparar.sh` corta desde el fotograma 59, el primero sin nombre, y quita el audio. La portada la dibuja la app con el nombre de cada persona. Revertir: cambiar el fotograma en el script.
- **Entera, nunca recortada por los lados.** Alrededor sigue el color de fondo de cada fotograma y los bordes se funden. En escritorio continúa la retícula.
- **Si la película no está lista, no se espera:** sigue la versión nativa. Solo desde Ajustes la portada espera hasta 6 s, porque ahí no hubo registro durante el que descargarla.
- **Quién la ve:** cuentas de menos de 7 días, una vez (`user_metadata.entrada_vista`). No la ven sola los invitados ni quien llega por una invitación: vienen a un grupo que ya existe.
- **«Crear mi primer grupo» sustituye a las tres preguntas como primer destino.** Una decisión en vez de tres. Las preguntas siguen en «Prefiero ajustarlo paso a paso». Revertir: `router.push` de `(tabs)/index.tsx` y de `Entrance.tsx`.
- **Colores:** la entrada usa la paleta exacta de las instrucciones (`film` en `tokens.ts`); la app sigue con la del kit (Pino #1F5442). El círculo cambia de una a otra durante el vuelo. Unificarlas es decisión de Sergio.
- **Métricas:** `film_started`, `film_completed`, `film_skipped` (segundo) y `film` en `group_created`. Solo con permiso. Migración `20261222120000_entrada_metricas.sql` **sin aplicar**: hasta entonces el servidor descarta esos eventos.
- **iOS y Android nativos ven la versión dibujada** hasta añadir `expo-video` y tener una compilación de EAS con que probarlo.
