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

## Nivel premium (22/12/2026)

- **El viaje del círculo está hecho a mano** (`src/components/brand/flight.tsx`), porque Expo Router y Reanimated no traen elemento compartido estable en web. Solo web: en nativo no se activa. Para quitarlo: retirar `FlightLayer` de `app/_layout.tsx`.
- **`asyncRoutes` desactivado en web:** la primera navegación se paraba unos 330 ms. Cuesta un 9 % más de JavaScript inicial (893 a 975 KB comprimidos). Se revierte en `app.json`.
- **Arrastrar reparte, no guarda.** Igual que juntar las mitades abre y no acepta. Guardar sigue siendo un botón.
- **Tras aceptar se propone el siguiente gasto por decidir**, sin cuenta atrás ni avance automático. Rechazar sigue pidiendo motivo.
- **El punto de Actividad** solo sale si algo espera a esta persona, y no lleva número: no se mete prisa.
- **QR con corrección de errores alta** para que el círculo del centro no impida leerlo.
- **No se han hecho:** rachas, confeti, sonidos ni deslizar para aceptar. Con dinero de otras personas, un gesto accidental sale caro.
- El verde sigue siendo el del kit (#1F5442): falta que Sergio decida.

## Formatos en inglés (22/12/2026)

- **Inglés británico (`en-GB`), no estadounidense.** Mantiene día/mes/año, el orden que ya piden los campos de fecha. Con mes/día, un 03/04 cambiaría de significado entre dos personas del mismo grupo.
- **Lo ambiguo se rechaza, no se adivina.** «1,234» es mil doscientos treinta y cuatro en inglés y se rechaza en español; «12.345», al revés. «12.50» y «12,50» valen en los dos.
- **CSV según el idioma:** «;» y coma decimal en español, «,» y punto en inglés. El importador lee los dos.
- **El importe para pegar en el banco sigue con coma**, porque Bizum y los bancos españoles lo esperan así.

## La segunda persona (22/12/2026)

- **Entrar sin cuenta es el camino principal del enlace.** Producción exige confirmar el correo al registrarse, y eso saca a la persona de la invitación. «Ya tengo cuenta» sigue a un toque, y desde ahí se puede crear una. Se quitó «Crear cuenta para unirme».
- **Se quitó «Abrir en la app».** No hay app publicada y el enlace propio (`easycounts://`) daba error. Vuelve con los enlaces universales, que necesitan el Team ID de Apple y la huella SHA-256 de Android.
- **Aceptación legal de quien entra sin cuenta:** va en el alta con la misma línea y versión que el registro. Sin migración: el servidor ya la guardaba.
- **«¿Eres Bruno?» se propone, no se da por hecho,** aunque el nombre coincida: quedarse con los gastos de otra persona es cosa seria.
- **Las pantallas de espera preguntan cada 3 segundos** (cada 10 pasados dos minutos) y se callan en segundo plano. Más simple que un canal en directo y sin tocar el servidor. Se cambia en `src/lib/usePoll.ts`.
- **La vista previa del enlace en WhatsApp es igual para todos:** no dice ni el grupo ni quién invita.
- **`canWrite` tiene en cuenta al invitado:** no se ofrece nada que el servidor vaya a rechazar.

## Registro comprobable y seguridad (23/12/2026)

- **El registro lo escriben disparadores de la base de datos, no la app.** Así queda constancia también de un cambio hecho a mano. Se quita borrando los disparadores `t_ledger`; no cambia ninguna tabla que ya existiera.
- **Cada eslabón guarda cómo quedó el gasto, no solo su huella.** Ocupa más, pero el informe enseña el importe y el rechazo anteriores tras una edición.
- **El registro responde desde el día en que se aplique la migración.** De lo anterior solo consta el estado de ese día, y el informe lo dice («desde el…»).
- **Lo que no prueba está escrito en `/verificar`:** ni que un gasto sea cierto, ni la identidad, ni una garantía ajena a easycounts. Quien controle toda la base de datos podría rehacerlo todo; contra eso hace falta el sello cualificado, que Sergio ha aplazado. Nunca se dice que tenga validez judicial.
- **La página pública no da nombres ni conceptos:** solo fechas, recuentos y total, y hace falta la huella exacta.
- **El CSV lleva la huella del archivo de datos,** no la suya: lo que se comprueba palabra por palabra es ese archivo.
- **El PDF de la web se imprime desde la misma página,** porque `expo-print` ignora el informe en el navegador. Está en `src/lib/printHtml.ts`.
- **Llevarlo a solas crea a «El otro hogar» sin cuenta,** para que el reparto salga bien sin avisar a nadie. El grupo y el informe avisan de que es de una sola parte.
- **No se guarda si alguien abre la pantalla de seguridad ni qué contesta.** La salida rápida se recuerda solo en ese dispositivo.
- **«Sin mensajes» lo activa cualquiera y lo quita solo quien lo activó.** Lo hace cumplir el servidor.

## Borde superior en iPhone (23/12/2026)

- **Un elemento fijo invisible (`#borde`) le dice a iPhone de qué color es la franja de la hora.** Desde iOS 26 el sistema difumina el borde de la web instalada si no encuentra arriba un elemento fijo con color; `theme-color` ya no cuenta. No pinta ni recibe toques. Está en `src/lib/topEdge.ts`; para revertirlo, quitar `#borde` de `+html.tsx`.
- **El tema elegido en Perfil se aplica desde el primer fotograma,** con un guion mínimo en la cabecera. Antes se arrancaba siempre con el del móvil.

## Sistema de trabajo (23/12/2026, Sergio)

Sale del encargo de Sergio del 23/12. Cómo se aplica: `docs/TRABAJO.md` y `docs/AUDITORIA.md`.

- **Orden si dos consejos chocan:** seguridad, dinero, privacidad y reversibilidad; documentación de Claude Code; evidencia del repo y de usuarios; contexto y skills; lista operativa; criterio de producto.
- **Lo que no puede romperse no vive solo en un texto:** es una regla deny, un hook, una prueba o el CI.
- **Las pruebas de aceptación no las cambia quien escribe el código.** Si una parece mal, se para y se pregunta.
- **Nunca se usa el modo sin permisos.** Hasta tres tareas en paralelo.
- **Fechas:** compilaciones instalables antes del 28/12, prueba cerrada de Google Play desde el 05/01, publicación el 30/01 solo si están en verde las puertas legal, de privacidad, de pagos y de dos personas. Sustituye al calendario por semanas del 22/12.
- **Nada de datos reales** hasta tener autorización profesional.

Decisiones técnicas de Claude en ese encargo, reversibles:

- `CLAUDE.md` es la única fuente; `AGENTS.md` solo apunta a él, porque Claude Code no lee los dos.
- `PROGRESS.md` pasa a ser solo el estado. El historial anterior está en `git show 967dbed:PROGRESS.md`; el plan por fases, en `git show 967dbed:docs/PLAN.md`.
- Migrar Supabase **pregunta** en vez de estar prohibido: es la única acción externa que Sergio aprueba a menudo desde el chat.

- **Fuera de alcance**, de decisiones anteriores: chat general, calendario de custodia, asesoramiento legal, mediación dentro de la app, tarjetas, préstamos y cuenta conjunta.

**Pendiente de Sergio y Jorge** (no decidido, aunque haya propuesta): titular de las cuentas de tienda, coparentalidad primero, precios del pase, nombre final y verde (`#1F5442` o `#173B33`).

## Aceptar lo que se vio (23/12/2026, propuesta de Claude; se decide al fusionar)

- **Se decide sobre una versión concreta.** Si el gasto cambió, el servidor lo rechaza, la pantalla se actualiza y la persona vuelve a decidir. No se acepta sola la nueva versión, aunque el cambio sea pequeño.
- **La versión es opcional en el servidor**, para no romper los móviles con la app anterior. Cuando no quede ninguno, se hace obligatoria.

## Importar y exportar sin inventar cifras (23/12/2026, propuesta de Claude; se decide al fusionar)

- **Una devolución no se importa: se enseña con su motivo.** El servidor solo admite gastos positivos, y darle la vuelta cambiaría quién debe a quién. Reversible si algún día hay devoluciones de verdad.
- **Otra moneda tampoco se convierte al importar.** Se avisa para apuntarla a mano, donde sí se elige el tipo de cambio. De Tricount se usa su importe ya convertido, solo si se sabe en qué moneda está.
- **El reparto del archivo manda; si no cuadra al céntimo, la fila no entra.** Sin reparto, a partes iguales, y se dice en cada fila.
- **Se leen todos los gastos, en páginas de 500.** Una lista incompleta es un error, no un resultado. A cambio, un grupo de miles de gastos descarga más al entrar.
- **Quitar a alguien pide dos toques y dice lo que queda por saldar, pero no lo impide.** Impedirlo dejaría atrapado un grupo cuando la otra persona no paga.

## Frases que prometían de más (23/12/2026, aprobado por Sergio)

- **Fuera de la app «informe legal», «juzgado» y «ni se entera».** Daban a entender validez oficial o una garantía que easycounts no puede dar. No cambia ninguna función. Sustituidas en `es.ts` y `en.ts`; la redacción nueva es de Claude y no la ha visto un abogado. Revertir: el commit de este bloque.

## Importar: quién es quién (23/12/2026, propuesta de Claude; se decide al fusionar)

- **Un nombre que no está en el grupo se pregunta, no se adivina.** «Ana García» no se da por Ana sola: importar a la persona equivocada cambia quién debe a quién. Se elige una vez por archivo.
- **Dos nombres del archivo no pueden ser la misma persona.** Se avisa y no se importa nada.
- **Elegido y guardado el primer gasto, ya no se cambia**, para no mezclar dos repartos en la misma importación.

## Arranque, salidas y seguridad (23/12/2026, propuesta de Claude; se decide al fusionar)

- **«Cerrar sesión» cierra solo este dispositivo.** Antes cerraba todos sin decirlo. Para todos hay otra fila. Se revierte en `auth.tsx` (`scope`).
- **Al salir se borran los gastos sin enviar**, avisando antes: en un móvil compartido, quien entrase después podría verlos.
- **Un formulario a medias pregunta antes de salir, menos con la salida rápida**, que nunca espera a nadie.
- **Las fotos se limpian en el móvil, sin recomprimir.** Si una está dañada y no se puede limpiar, no se sube.
- **La política de contenido va dentro de cada página, con la huella de sus guiones.** Así no hay que permitir guiones en línea. Las cabeceras globales van en `vercel.json`.
- **El lector de recibos se sirve desde la propia web** en lugar de jsDelivr: unos MB más en cada publicación, cero terceros.
- **La sesión web sigue en el almacenamiento del navegador.** Una cookie que el código no pueda leer exige un servidor propio delante de Supabase. La política de contenido reduce el riesgo, no lo elimina.

## Uso diario (23/12/2026, propuesta de Claude; se decide al fusionar)

- **«Aceptar varios» no trae nada marcado.** Aceptar es un sí de cada persona: se marca gasto a gasto o con «Marcar todos», y el botón dice cuántos y cuánto. Cada uno se acepta en la versión que se vio.
- **Buscar mira dentro del grupo, con lo ya cargado.** No hay buscador global. El total de los resultados deja fuera los rechazados y lo dice.
- **Un recurrente puede repartirse por porcentaje.** Los anteriores siguen a partes iguales. Si una regla se para porque alguien salió, el grupo lo ve y dice quién.
- ~~Un recibo se quita solo mientras nadie más haya decidido.~~ Desde el 27/12 lo borra siempre quien lo subió (ver el final).
- **Cambiar el idioma recarga la app.** Los textos se eligen al arrancar; cambiarlos en caliente obligaría a rehacer todas las pantallas.
- **El día se calcula con la hora de Madrid**, no con UTC. La regla de plazos de aceptación se queda como estaba. Si algún día hay usuarios en otras zonas, habrá que guardar la zona del grupo.
- **La base hace tareas cada noche** (`pg_cron`): recurrentes, plazos y limpieza. La limpieza borra enlaces de invitación caducados o anulados hace más de 90 días, métricas de más de 13 meses e invitados sin actividad en 90 días que no están en ningún grupo. Lo borrado no se recupera. Se para con `cron.unschedule`.

## Sin conexión y datos propios (23/12/2026, propuesta de Claude; se decide al fusionar)

- **La copia para abrir sin conexión guarda solo la app**, nunca datos de cuentas ni las páginas de invitación o de mediador. Los datos siguen en la copia que ya había, que se borra al salir. Se revierte quitando el registro de `/sw.js` en `src/app/_layout.tsx`.
- **Con red que no contesta se enseña la copia a los 8 segundos**, con su aviso y su fecha. Antes la pantalla se quedaba girando.
- **Abrir sin conexión con la sesión caducada deja leer, no escribir.** El servidor sigue pidiendo una sesión válida para todo.
- **«Descargar mis datos» dice lo que no incluye**, en `not_in_this_file`, en lugar de callarlo.
- **Las librerías con avisos no se tocan ahora.** `npm audit` da 29 (7 altos, 22 medios). `npm update` cambiaba 4.141 líneas y solo quitaba uno. Todos están en herramientas de desarrollo o en código de `react-native-svg` que no llega a la web publicada. Se vuelve a mirar con el próximo Expo SDK.

## Infraestructura de confianza (24/12/2026, propuesta de Claude; se decide al fusionar)

- **Sin servidor propio delante de Supabase.** La puerta única es una función que PostgREST ejecuta antes de cada petición. Se apaga con una orden. Motivo y límites en `docs/ARQUITECTURA.md`.
- **Quien observa no paga ni entra en el reparto.** No se le pregunta, así que tampoco se le carga nada. Para incluirle hay que cambiarle el papel, y eso queda registrado.
- **Una disputa solo la cierra quien la abrió, o corregir el gasto,** que vuelve a preguntar a todos, aunque estuviera preaprobado.
- **Los grupos sin nadie con cuenta se borran:** en el momento si quien se va borra su cuenta y estaba a solas; a los 90 días si todos salieron. No se recupera.
- **Los informes y cierres ya hechos conservan los nombres.** Son la prueba de cómo estaba ese día, y cambiarlos rompería su huella. La app lo dice antes de borrar. Falta el visto bueno legal.
- **El registro de permisos es otra cadena,** para no invalidar los informes ya emitidos.
- **Los avisos no dicen quién, qué ni cuánto.** Se pueden leer con el móvil bloqueado delante de otra persona.
- **Si contar peticiones falla, la petición pasa.** Prefiero dejar pasar un abuso que dejar a alguien sin sus cuentas.
- **Sin cifrado adicional por campo:** no protegería de quien entre en el servidor. Obligatorio cuando haya tokens de banco.

**Pendiente de Sergio:** `registro_encadenado_test.sql` está protegida y tiene dos cosas que tocar: cambia a mano un importe sin su reparto, lo que impide cerrar del todo la regla «el reparto suma el total», y falla de 00:00 a 01:00. Con su OK son dos líneas.

## Primera carga (24/12/2026, propuesta de Claude; se decide al fusionar)

- **Fuera `zod`.** Solo comprobaba seis variables de entorno y era 0,5 MB de los 4,1 MB de código (788 a 711 KB comprimidos con brotli). `src/lib/env.ts` las comprueba a mano y con prueba. Si algún día hacen falta esquemas, que no entren en la primera carga.
- **Medido y descartado**, con 4G lenta simulada: pedir la letra a la vez que el código (0,05 s, dentro del ruido); recortar la letra a alfabeto latino (46 KB, pero los nombres en cirílico saldrían con otra letra); el recorte automático de código de Expo (34 KB más, pero sigue marcado como inestable); y volver a `asyncRoutes`, que ya se descartó el 22/12.
- **Lo que queda pesa por necesidad:** animación, gestos, navegación y Supabase. Bajar mucho más pide una portada aparte sin la app (punto 116 del listado).

## Repetir un gasto (24/12/2026; lo pidió Sergio, los detalles son propuesta de Claude y se deciden al fusionar)

- **Se repite lo guardado, no lo que mande la app.** El servidor copia importe, quién paga, reparto, categoría e hijo del propio gasto. Si los porcentajes o las partes no dan exactamente los céntimos guardados, mandan los céntimos.
- **Aceptar uno no acepta los siguientes.** Cada fecha entra pendiente, como hasta ahora, y quien acepta lo lee antes de decidir. Rechazar uno tampoco para los siguientes: lo para quien creó la regla o quien administra.
- **El gasto es la primera vez.** Las fechas ya pasadas no se recuperan: pudieron apuntarse a mano. En Gastos recurrentes, crear una regla con fecha pasada sigue apuntándolas, como antes.
- **No se repiten** los extraordinarios (cada uno necesita su visto bueno), los que pagaron varias personas ni los rechazados o en disputa. Se dice por qué; nunca se apaga el interruptor sin avisar.
- **Editar o borrar el gasto no toca la regla, ni al revés.** La pantalla lo avisa. La nota y el recibo no se copian. En otra divisa se repite el importe en la del grupo, sin recalcular el cambio.
- **El céntimo que sobra va por el orden de la regla,** no por el identificador interno: así toca siempre a la misma persona que en el gasto de origen. En reglas ya creadas puede cambiar a quién le toca ese céntimo; el total no cambia.
- **Constancia en dos sitios:** el historial del gasto (marcado, cambiado, en pausa, parado) y `audit_log`, donde las reglas no entraban.
- Cómo revertirlo: `docs/MARCHA_ATRAS.md`.

## Entrada nueva, «Elegir para qué» (27/12/2026)

- **Se pregunta para qué, no con quién,** y se puede elegir más de uno (folios de Sergio). Cada elección crea su grupo.
- **Fuera «Saltar» y las divisas** (folios de Sergio). Si falla la red sale «Ver mis grupos», para no encerrar a nadie (Claude). La divisa es la del perfil.
- **De entrada, Pareja, Piso y Coparentalidad; el resto en «Más opciones»** (Sergio, 27/12). **Sustituida el 29/12**: ver «Tipos de grupo definitivos». La cuarta, Finanzas personales, aparece cuando exista.
- **El botón dice qué falta** («Elige al menos una opción») y cada opción lleva su icono (Claude, 28/12, del prototipo de Lovable que pidió Sergio). Los iconos son los del kit, no los de barras del prototipo: dos barras iguales ya significan «al día» (`DISENO.md` §0.2). Revertir: `pickOne` e `icon` en `primer-grupo.tsx`.
- **Con varios grupos se acaba en la lista** y no invitando: invitar pide elegir a cuál (Claude). Con uno, todo sigue igual.
- **Pendiente:** si el grupo se crea pero la respuesta se pierde, reintentar crea otro. Ya pasaba; se arregla con una clave de cliente, que pide migración.

## Vercel en el plan gratuito (27/12/2026)

- **Pasar a Pro se valora más adelante** (Sergio, 27/12). Mientras, se optimiza el gratuito. Límites, medidas y cuándo deja de valer: `docs/VERCEL.md`.
- **Solo se compilan `main` y las ramas `vista-*`** (Claude). Las vistas previas eran unas 4 de cada 5 compilaciones, y hacían cola con producción. El CI sigue exportando la web en cada PR. Revertir: quitar `git` de `vercel.json`.
- **Código, letra y película se guardan 30 días en el navegador** (Claude). Llevan huella en el nombre. No un año: Vercel podría poner la misma cabecera a un «no encontrado», y así caduca. Revertir: quitar las dos reglas de `headers`.

## Edad y prueba de aceptación (27/12/2026; plan aprobado por Sergio, los detalles son de Claude)

- **18 años o más** (Sergio, 27/12). Una casilla sin marcar en el registro, al entrar con un enlace y con Apple o Google. Sin fecha de nacimiento: guardar menos es mejor.
- **Lo comprueba el servidor, en la puerta única,** y no solo la pantalla. Se enciende con una orden después de publicar la web (`docs/OPERACION.md` §6): encenderlo antes dejaría sin altas a la versión publicada.
- **A quien ya tenía cuenta no se le pregunta ahora.** Se hará una sola vez, con los textos definitivos: subir `OLDEST_VALID_VERSION` en `src/lib/legal.ts`. Mientras, cada alta guarda la versión exacta que leyó.
- **La prueba que queda** lleva condiciones, privacidad y edad, no el permiso de publicidad. La huella del correo lleva clave: sin ella se adivinaría probando direcciones. Sigue siendo un dato personal seudonimizado, no anónimo.
- **De un invitado no queda prueba:** sin correo no habría forma de saber de quién es.
- **Tres años** es una propuesta. La cambia una línea de `private.tareas_diarias`; falta el criterio del abogado.
- **En la invitación, la casilla va fija junto al botón.** En el formulario quedaba tapada en un iPhone normal.
- El borde de todas las casillas pasa a un tono más oscuro: sin marcar casi no se veía.

## Contar sin preguntar, con el sí de todos (27/12/2026; plan aprobado por Sergio, los detalles son de Claude)

- **Hace falta el sí de todas las personas con cuenta,** en cualquier tipo de grupo. Vale para el interruptor y para toda regla que no pregunta: preaprobado, solo informar y urgente. Quien observa no decide. Si dependiera del tipo de grupo, bastaría con cambiarlo.
- **Se aceptan reglas concretas, no «las reglas».** Subir un importe es otra regla. Quitar una que frenaba (pedir permiso, informar, urgente) también vuelve a preguntar, porque abre lo que antes no contaba. Proponer una nueva no para las ya acordadas.
- **Mientras falta alguien se pregunta cada gasto,** que es lo de siempre. Nada se bloquea.
- **Cualquiera lo retira al momento** sin administrar el grupo. Lo que ya contaba no cambia.
- **Quien entró sin cuenta tiene que crearla para aceptar** (27/12, de Claude). Aceptar vale para todos los gastos futuros y de un acceso sin correo no se puede saber quién fue. La pantalla lo dice y lleva a crearla; mientras tanto se pregunta. Para cambiarlo haría falta que `acordar_reglas` admitiera invitados.
- **Decir que no no insiste:** «Prefiero que se pregunte» quita el aviso hasta que las reglas cambien. Se recuerda solo en ese dispositivo y no se le cuenta a nadie; los demás ven que falta esa persona.
- **Se comprueba en la base, no en la pantalla:** el interruptor es un `update` directo que también hacen las versiones anteriores.
- **Nace apagado y se enciende después de publicar la web** (`docs/OPERACION.md` §7). Por eso las pruebas anteriores, que son protegidas, siguen comprobando el modo apagado. Propuesta para Sergio: pasarlas al encendido cuando lleve un tiempo en producción.
- **El silencio pactado sigue aparte.** Queda abierto que quien administra pueda acortar el plazo después de pactarlo (`docs/RIESGOS.md`).
- Cómo revertirlo: `docs/MARCHA_ATRAS.md`.

## Recibos que se borran y descarga completa (27/12/2026; «recibos, borrables», Sergio; los detalles son de Claude)

- **Quien subió un recibo lo borra siempre,** también aceptado, cambiado por otro o fuera del grupo. Sustituye a la decisión del 23/12 («solo mientras nadie más haya decidido»). Quien administra pero no lo subió sigue con la regla anterior.
- **El gasto no cambia de estado.** Quien lo aceptó lo vio en su momento; el historial dice quién borró el recibo y cuándo, y puede ponerlo en disputa. Un gasto urgente sin recibo vuelve a pedir permiso al vencer el plazo, como siempre.
- **Los recibos cambiados también se ofrecen,** porque seguían guardados sin que nadie los viera.
- **Va por una función nueva** (`borrar_recibo`). `quitar_recibo` queda como estaba: la usan las versiones anteriores y la comprueba una prueba protegida.
- **Al borrar la cuenta se pregunta por los recibos, sin marcar.** Borrarlos quita a los demás un justificante. Si falla el borrado, la cuenta no se toca.
- **La descarga es un ZIP hecho en el dispositivo,** sin servidor ni dependencia nueva. Si pesa más de 80 MB sale en partes. Lo que no se ha podido leer se dice en la pantalla y dentro.
- **De un grupo dejado solo sale la parte propia:** ni nombres ni repartos ajenos, y sin el texto de los informes, que sí los lleva.
- **Los informes propios van enteros,** con datos de otras personas: se generaron teniendo acceso, y el LEEME lo avisa. Lo revisa el abogado.
- Cómo revertirlo: `docs/MARCHA_ATRAS.md`.

## Denuncias y personas sin cuenta (27/12/2026; plan aprobado por Sergio; los detalles son de Claude)

- **Nace cerrado,** y no se abre sin un correo que no sea de ejemplo. Un formulario que nadie lee es peor que ninguno.
- **Denunciar no deja rastro en el grupo:** ni mensaje, ni aviso, ni auditoría. La pantalla tampoco repite lo denunciado, por si alguien mira.
- **La respuesta se consulta con una referencia,** no en una lista del perfil: quien abra ese móvil no debe encontrar las denuncias. Sí van en «Descargar mis datos», que es un derecho.
- **Ocultar quita textos y recibo, nunca importes.** Los saldos no se mueven. Lo retirado deja de leerse también en el registro y en la auditoría; la cadena sigue íntegra. Se puede deshacer, salvo el recibo.
- **Una cuenta bloqueada ve, descarga, recurre y se marcha.** No escribe nada más.
- **Se decide desde el panel de Supabase,** con motivo y nombre obligatorios. No hay pantalla de administración: sería otra puerta que proteger para un volumen que hoy es cero.
- **easycounts nunca avisa a quien aparece sin cuenta.** Escribe el mensaje y lo manda quien quiera. «Ya lo sabe» y «No es seguro» dejan la misma marca, solo en el dispositivo: si se guardara cuál, delataría a quien lleva las cuentas a solas.
- **Las denuncias contestadas se borran al año.** Plazo propuesto; lo confirma el abogado.
- Cómo revertirlo: `docs/MARCHA_ATRAS.md`.

## Infraestructura para 1.000 usuarios (27/12/2026; el criterio es de Sergio, los detalles son de Claude)

- **Decide Sergio:** infraestructura aburrida, barata y desechable; un monolito, PostgreSQL, ampliar la máquina antes de partir servicios, y nada nuevo hasta que una medida lo pida por escrito.
- **Interpretado sobre Supabase y Vercel,** no como una mudanza a un servidor propio con Nginx. Motivo y cifras en `docs/INFRAESTRUCTURA.md`. Vercel Pro sigue sin decidir.
- **Decide Sergio (28/12):** activar Supabase Pro (25 $ al mes) el 05/01/2027, para tener copias tres semanas antes del lanzamiento. El pago lo hace él. Descartado: esperar al 25/01 o seguir gratis con copias manuales.
- **Los recibos se suben con `cacheControl: '0'`.** Supabase deja por defecto una hora de copia en el navegador. Las fotos de perfil siguen igual: su dirección ya vale una hora. Revertirlo: quitar esa opción en `uploadReceipt`.

## Marca nueva en azules (27/12/2026, Sergio)

- **Se adopta el logo definitivo** (anillo abierto y dos barras) en toda la app: color, letra, formas, movimiento, iconos y película. Sustituye al círculo partido, al verde y al melocotón en `DISENO.md`, `TASTE.md` y las instrucciones del proyecto. Lo pidió Sergio: «con todos estos nuevos diseños, no con lo que tenemos hecho anticuado» y «la gama de colores debe irse hacia la gama de azules, no de verdes».
- **Los azules exactos los eligió Claude** (`#113A78`, `#0D6AD7`, `#97C9FD`): misma escalera de claridad que los verdes de la lámina. Se cambian en `src/theme/tokens.ts`; las imágenes, volviendo a lanzar `scripts/marca/generar.cjs`.
- **La película se dibuja en código.** El vídeo llevaba el logo viejo quemado. Se va `expo-video`. Volver: `git revert` de esta rama.
- **El gesto pasa a ser horizontal:** la barra de abajo se desliza hasta quedar a ras. Sigue sin aceptar ni pagar nada.
- **Los archivos del Drive siguen en verde.** Son de Jorge y no se tocan. El kit azul está aparte.

## Proyecto de Expo (27/12/2026; lo pidió Sergio, los detalles son de Claude)

- **En la organización `easycountss-team`, no en la cuenta personal.** Expo lo recomienda y permite dar acceso a Jorge sin compartir contraseña. Se puede transferir a otra cuenta desde los ajustes del proyecto en Expo; entonces hay que cambiar `owner` en `app.json`.
- **Las variables públicas van en `eas.json`,** no en el panel de Expo: ya estaban publicadas en `.env.example` y así se revisan en un PR. Si se cambia la clave publicable, hay que cambiarla en los dos archivos.

## Auditoría frente al estudio de vídeos (28/12/2026)

Tomadas por Claude sin preguntar; se revierten deshaciendo el commit de la rama `auditoria-videos`.

- **Cada error repetido, una comprobación automática.** `reglas_de_la_casa_test.sql` mira el catálogo entero (RLS, vistas, céntimos enteros, `search_path`, escritura a mano), así que una tabla nueva entra sin que nadie escriba su prueba. ESLint prohíbe `parseFloat` en la app.
- **Los avisos de cobro rechazan compras de prueba y claves sin configurar.** Con la variable vacía, «Bearer undefined» entraba. No estaban desplegados.
- **El pase no anuncia el banco ni enseña un botón que no paga.** Vuelve a la lista (`INCLUDED_NOW`) cuando haya proveedor.
- **Decide Sergio (tarjeta, 28/12): «Movimientos» se oculta hasta que haya un banco conectado.** Detalles de Claude: tampoco se pregunta por el banco al empezar; quien ya estaba en la lista de espera puede salir desde Perfil; las pantallas siguen en su dirección para poder probarlas. **Cambiado el mismo día: ver «Movimientos con datos de ejemplo».** Todo vuelve con `BANK_READY` en `src/features/bank/available.ts`; al enlazar el banco (PR 55), que lo decida el interruptor del servidor.

## Enterarse de los fallos de la app (28/12/2026)

Tomadas por Claude sin preguntar; se revierten con `docs/MARCHA_ATRAS.md`.

- **Registro propio y mínimo, no un servicio externo.** Un recuento por día en nuestra base: sin otro proveedor que tratar en la privacidad ni coste. El mensaje del error no se guarda, porque puede llevar un nombre o un importe; a cambio, algunos fallos costará más reproducirlos.
- **Solo con la sesión iniciada.** Abrirlo sin sesión sería otra función pública, y su número está limitado por una prueba. Un fallo en la bienvenida o el registro no se ve.
- **Alarma a partir de 10 fallos entre hoy y ayer.** Es una suposición: ajustarla con el uso real.

## Hábito: apuntar sin buscar dónde (28/12/2026; lo aprobó Sergio, los detalles son de Claude)

- **Decide Sergio:** «Añadir gasto» es el botón principal del inicio, por delante de «Crear grupo»; el concepto es opcional fuera de coparentalidad; «grupos vivos» es la medida principal y la definición de la meta de 100.000 usuarios.
- **Grupo propuesto:** el último usado en ese móvil; si no hay, el más nuevo. Siempre se ve y se cambia antes de guardar, sin perder importe ni concepto. Lo escrito pasa en memoria, nunca en la dirección.
- **Sin concepto se guarda la categoría o «Gasto».** La base sigue exigiendo un texto. En coparentalidad se pide, porque la otra parte tiene que saber qué acepta.
- **El reparto de la última vez se propone, no se aplica.** Sale de los gastos del grupo. El pactado por categoría o hijo va antes. Los importes exactos no se repiten.
- **Al quedar al día se dice un dato real** (gastos del mes, ninguno pendiente) y solo si es verdad para todo el grupo. En coparentalidad, no.
- **«Vuestro año» no lleva importes, nombres ni conceptos,** y no existe en coparentalidad. Queda gratis, fuera del pase del grupo: lo propuso Claude y Sergio lo deja así de momento (28/12). Para revertirlo, ponerlo detrás del pase.
- **Avisos nuevos:** saldo pendiente, como mucho uno por persona y semana y nunca en coparentalidad ni con «sin mensajes»; y resumen del mes, uno al mes. Se silencian por separado.
- **No se han hecho:** el widget, los accesos directos nativos ni recibir un tique desde la galería, que necesitan código nativo y un móvil; ni el aviso de un movimiento del banco, porque no hay banco conectado y los movimientos no salen del dispositivo.

## Reglas de producto (28/12/2026, Sergio)

- **`docs/REGLAS_PRODUCTO.md` se aplica siempre.** Las cambia Sergio.
- **El resumen para compartir pasa a ser gratis.** Sustituye esa parte de la monetización del 22/12: es como otra persona conoce la app.
- **El banco, cuando llegue, solo con pase o prueba y con tope semanal de consultas.** Cada consulta cuesta dinero.

## Ordenar «Tus grupos» (28/12/2026; los detalles son de Claude)

- **El orden es de cada persona y vive en su dispositivo,** sin migración y sin enviarlo a nadie. Si Sergio lo quiere igual en todos sus dispositivos, hará falta guardarlo en Supabase. Para revertirlo, quitar `src/features/groups/order.ts` y `GroupSorter.tsx`.
- **Sin orden propio, todo sigue igual:** primero donde te toca hacer algo. Con orden propio manda la persona: lo pendiente se marca en su fila, pero no la mueve. Un grupo nuevo sale arriba. «Volver al orden automático» lo deshace.
- **Ordenar es un modo aparte,** con «Listo»: en la lista normal, tocar abre el grupo y arrastrar desplaza la página. Se arrastra por el asa o se usan las flechas.
- **El nombre lo cambia quien administra el grupo,** como en Ajustes, con la misma comprobación en el servidor.

## Movimientos con datos de ejemplo (28/12/2026)

- **Sergio pide que «Movimientos» vuelva, con datos sintéticos.** Sustituye a la decisión de ocultarla del mismo día. Lo demás del PR 67 sigue: ni el pase ni las preguntas del principio prometen banco. Para ocultarla otra vez, `MOVEMENTS_SAMPLE = false` en `src/features/bank/available.ts`.
- **Un movimiento inventado no puede llegar a un grupo real** (Claude). Antes sí podía: creaba un gasto falso que otras personas tenían que aceptar. Ahora la demostración usa «Piso de ejemplo» y «Viaje de ejemplo», y `share.ts` rechaza mezclar lo inventado con lo real.
- **La pestaña abre ya con los datos puestos** (Claude), marcados como demo en cada pantalla. Se quitan con un botón y no vuelven solos.

## La puerta a «Movimientos», en Actividad (29/12/2026, Sergio)

- **Segunda versión el mismo día (Sergio):** la primera era grande, azul maciza y arriba. Ahora es literalmente el botón «Añadir gasto», abajo y con el fondo casi transparente. «Con datos de ejemplo» ya no cabe en el botón: lo dice el lector de pantalla y, nada más entrar, el aviso «MODO DEMO». Sustituye a lo que sigue sobre el aspecto.
- **Se entra por un botón en Actividad,** translúcido, con profundidad contenida y movimiento. Sergio pidió publicarlo directamente.
- De Claude: sin pestaña propia, porque dos entradas al mismo sitio se pisan; la ruta `/movimientos` no cambia y «Volver» deja en Actividad. Para recuperar la pestaña, volver a poner `Tabs.Screen name="movimientos"` y mover allí la pantalla.
- De Claude: el botón dice «Con datos de ejemplo» mientras no haya banco. Con `BANK_READY`, «Tu banco, solo para ti».
- Rutas valoradas (autoevaluación): botón azul liso (7), tarjeta con los últimos cargos (7,5: enseña datos privados antes de entrar) y las dos barras del logo como hojas tras un cristal (9, elegida).

## «Tus grupos» sin total y con el saldo en el logo (29/12/2026, Sergio)

- **Fuera el importe total de la cabecera:** los grupos van directamente debajo del título.
- **El logo de cada grupo cambia con tu saldo:** a cero, el de siempre; te deben, barra de arriba corrida; debes, barra de abajo corrida y en amarillo.
- **Colores casi pastel, iguales en claro y oscuro, y sin verde** (Sergio, 29/12 12:34; sustituye al verde y al crema de esa mañana). Los tonos exactos son de Claude: cielo y `#4A97EE` si te deben; `#4A97EE` y amarillo pastel si debes.
- De Claude: correr también la barra amarilla, porque alineadas significa «al día» y el color no puede ir solo; y que lo pendiente de aceptar ya no mueva el logo de la lista, solo lo diga el texto. Para revertirlo, `balanceMark` en `src/components/brand/groupState.ts`.

## Editar grupos, eliminar para ti y menú fijo (29/12/2026, Sergio)

- **«Ordenar» pasa a «Editar»,** con papelera bajo el lápiz. Eliminar un grupo es solo para quien lo elimina: usa la misma función que «Salir del grupo», así que los demás siguen dentro y las cuentas no cambian. Doble confirmación.
- **El menú inferior está siempre,** en cualquier pantalla de la app. En escritorio sigue a la izquierda.
- De Claude: si lo llevas tú y hay más gente, hay que elegir antes quién se queda a cargo (el servidor no deja un grupo sin propietario); si no hay nadie más, el grupo se archiva; la segunda confirmación no hace caso durante 0,7 s para que un doble toque no elimine; el menú no sale en la película ni en el primer grupo, al aceptar condiciones, con la app bloqueada ni en el informe de solo lectura. Para revertir el menú, `src/components/AppBar.tsx`.
- El azul que acompaña al amarillo es el oscuro de los dos (`#4A97EE`).

## «Tus grupos» limpia (29/12/2026, Sergio)

- **Fuera de la pantalla, para siempre:** la tarjeta de permisos, los archivados y «Añadir gasto». Quedan los grupos, «Editar», «Crear grupo» y el enlace de invitación.
- De Claude: los archivados pasan a Perfil > «Grupos archivados», porque sin eso no se podrían consultar ni recuperar. Novedades y métricas ya no se preguntan, solo se activan en Perfil; la política de privacidad lo dice así, sin pedir aceptarla otra vez porque no se usa ningún dato más. Contrapartida: llegarán muy pocas métricas. Para volver atrás, `ConsentCard` en el historial de git.

## «Yo» y «Ajustes» (29/12/2026, Sergio)

- «Perfil» pasa a llamarse **«Yo»** («Me» en inglés) y se queda con el nombre, el correo y el modo discreto; el hueco es a propósito, para lo que venga. Todos sus apartados están en **Ajustes**, tras el engranaje de arriba a la derecha, que ocupa el sitio de la foto.
- De Claude: la dirección sigue siendo `/perfil`, para no romper enlaces; Ajustes es `/ajustes`. «Grupos archivados» va también a Ajustes. La foto se ve y se cambia en «Editar perfil». Los textos legales dicen «Ajustes» donde decían «Perfil», sin pedir aceptarlos otra vez: solo cambia dónde está el botón. Para volver atrás, revertir el PR.

## Dependencias con avisos de seguridad (29/12/2026, Claude)

- `overrides` en `package.json` fuerza `node-forge` 1.6, `domutils` 4.1, `css-what` 8.1, `css-select` 7, `glob` 14 y `minimatch` 11: Expo, Jest y `react-native-svg` aún piden versiones con fallos o sin arreglo compatible. Se quita cada línea cuando su paquete se actualice. Para volver atrás: borrar `overrides` y ejecutar `npm install`.
- Una sola clave por paquete y rango abierto (`glob@>=10`): con dos claves del mismo paquete, `npm ci` de npm 10 da por incompleto el archivo de bloqueo.

## Candado de los importes (29/12/2026, Sergio)

- En el grupo, saldos a la vista llevan un candado abierto, en lugar del ojo; ocultos, el candado cerrado de siempre. Para volver atrás, `ver` en vez de `abierto` en `grupos/[id]/index.tsx`.

## Menú y portada por tipo de grupo (29/12/2026, Sergio)

- Diseño de Sergio en imagen: menú Grupos, Mi dinero, «+», Actividad y Perfil, fijo como estaba, y portada de grupo con pestañas y tarjetas. **Sustituye** a lo del mismo día en tres cosas: campana en vez de dos flechas, «Perfil» en vez de «Yo» y «+» también en «Tus grupos» (el botón «Añadir gasto» no vuelve). El símbolo grande sale de la portada del grupo; sigue en la lista, el gasto y el pago.
- De Claude, qué lleva cada tipo (`src/features/home/template.ts`): coparentalidad no tiene metas, repaso ni «si cerraseis hoy», y los gastos se aceptan uno a uno; viaje y amigos no van por meses.
- «Aceptar los N» acepta justo los que se ven, con la versión vista. El titular solo suma lo aceptado y nunca redondea.
- **Metas:** cada persona apunta lo que aparta. No mueve dinero, no es un gasto y no toca saldos. El grupo ve el total; lo de cada cual, solo cada cual. Con dos personas, la resta lo revela: es inevitable si el total se ve.
- Las tablas de metas están en `private` y solo se llega por funciones. `permisos_cruzados_test.sql` mira las tablas de `public`; esto lo cubre `metas_test.sql`.
- «Mi dinero» suma tu parte en todos los grupos, por divisa y sin mezclar. No enseña movimientos del banco.
- Para volver atrás: revertir el PR. La migración solo añade; puede quedarse.

## Tipos de grupo definitivos (29/12/2026)

- **Familia, Pareja, Coparentalidad, Piso compartido y Viajes; en «Más opciones», Amigos, Eventos y Otro** (Sergio). El mismo orden en la entrada, en «Nuevo grupo» y en los ajustes del grupo.
- «Eventos» es un tipo nuevo (`evento`), con la plantilla de los viajes: no va por meses (Claude). Migración `20261229193715_tipo_evento`. Un valor de un enum no se quita: para revertir, se saca de `MORE_KINDS`.
- En las métricas, un evento cuenta como `other`: el catálogo de la base de datos no lo distingue (Claude).

## Menú definitivo y app por fases (29/12/2026)

- **Grupos, Calendario, «+», Actividad y Yo** (Sergio, 29/12, a propuesta de Claude). Sustituye a «Mi dinero» y «Perfil» como pestañas; «Mi dinero» pasa a Yo hasta que lleguen las finanzas personales.
- «+» solo añade: abre el gasto, y ahí abajo irá «Movimientos» (Sergio). `/movimientos` deja de marcar Actividad.
- El calendario de todos los grupos lee lo mismo que «Mi dinero» y comparte su copia sin conexión (Claude; sustituido por el apartado del calendario).
- **La vista móvil usa la base real** (Sergio, 29/12, en tarjeta; se le ofreció una de prueba). Las migraciones que solo añaden se aplican según salen; la web real no cambia hasta fusionar en `main`.

## Finanzas personales en «Yo» (29/12/2026)

- **Un apartado propio dentro de Yo, profesional por dentro y ligero a la vista** (Sergio, 29/12). Sustituye a «Mi dinero». Todo lo que sigue es de Claude y se puede cambiar.
- Cinco vistas: Este mes, Fijos, Límites, Metas y Año. Se escribe en `/finanzas/apunte`, aparte del «+» de los grupos: lo propio y lo compartido no se mezclan ni por error.
- **Entra = gastado + por llegar + apartado + lo que queda**, al céntimo. De los grupos cuenta solo su parte de lo aceptado; lo pendiente se dice y no suma. Las divisas no se convierten ni se suman.
- Si sale más de lo que entra, el titular dice la misma diferencia que enseñan las barras; lo apartado no es un gasto y se nombra aparte (`leadOf`).
- Cambiar un fijo vale desde una fecha: el pasado no se reescribe. «Solo esta vez» sustituye a esa vez; cero es «esta vez no hubo».
- Un límite no bloquea ni avisa fuera de esa pantalla, y pasarse no va en rojo: sin culpa (`docs/REGLAS_PRODUCTO.md`).
- Sin registro de cambios en la base: no hay otra persona a la que dar cuentas. Las metas son una cuenta, no mueven dinero.
- Un grupo que se deja sale también de los meses pasados: la app ya no puede leerlo.
- Revertir: volver a poner la fila de «Mi dinero» en `perfil.tsx`. Las tablas son nuevas y pueden quedarse sin uso.

## «Movimientos» se abre desde «+» (29/12/2026)

- **Sergio:** el «+» mantiene abajo el botón «Movimientos», como en producción. Sale de Actividad, para no tener dos puertas al mismo sitio (Claude).
- De Claude: con el gasto en blanco, abajo está «Movimientos»; en cuanto se escribe algo, «Guardar gasto» ocupa ese sitio. Así hay una sola acción abajo y nunca se pierde lo escrito. Para tenerlos a la vez, pintar los dos en `dock` de `gasto/nuevo.tsx`.
- De Claude: el botón va en la barra y no flotando. Flotando quedaba encima del anillo y el texto no se leía (visto en captura).
- De Claude: un movimiento se reparte como un gasto a mano: con el reparto acordado del grupo si está completo y, si no, a partes iguales. Antes iba siempre a partes iguales, también en un grupo 70/30. Vuelta atrás: `shareSplit` en `src/features/bank/share.ts`.
- Si «+» se abre dentro de un grupo, ese grupo va ya elegido al compartir. Con datos de ejemplo no se nota: solo valen los grupos de ejemplo.

## Plantilla propia para cada tipo de grupo (29/12/2026)

- Fase 2 de Sergio. Antes, viaje, amigos y eventos compartían plantilla. Ahora no se repite ninguna (Claude, `src/features/home/template.ts`; lo exige `template.test.ts`): piso lleva «Recibos»; viaje, «Día a día»; amigos, «Quedadas»; evento, «En qué se va»; familia abre por el presupuesto; coparentalidad, por hijos e informe.
- El piso pierde la pestaña «Repaso»: cerrar el mes sigue en «Acuerdo». Viaje pierde «Acuerdo»: las reglas siguen en los ajustes del grupo. Amigos pierde «Metas».
- Una quedada es un día con gastos: no se guarda nada nuevo. Dos planes el mismo día salen juntos.
- Un grupo vacío propone tres primeros gastos de su tipo. Solo rellenan el concepto.
- En «Nuevo grupo» se elige primero el tipo, porque de él salen el nombre y lo que trae.
- «Tu parte» lleva las dos barras de la marca: la tuya y la de los demás. Titulares a 40 px y tarjetas sin borde en claro, como en la imagen de Sergio; a menos de 360 px, titulares a 32.
- Sin migraciones. Para volver atrás: revertir el PR.

## Calendario de todos los grupos (29/12/2026)

- Pedido por Sergio (punto 3 de su esquema): unido, con semana, mes y año, enlaces desde cada fecha y filtros. Lo que sigue lo decidió Claude y se cambia en `src/features/calendar`:
- **Solo suma lo aceptado.** Lo pendiente se ve sin sumar; los recibos por llegar van en «por llegar»; cada divisa, aparte.
- **Los grupos archivados salen**, con sus gastos y sin pedir nada: un viaje cerrado sigue siendo parte del año. Las cuentas de Yo también los cuentan.
- **Un pago entre otras dos personas no sale**, y lo rechazado tampoco: su sitio es el historial del grupo.
- Hasta 12 meses hacia delante: más allá, un recibo fijo es una suposición. Hacia atrás, hasta lo primero apuntado.
- **Lo personal se filtra como un grupo más, «Personal»**, y solo aparece si hay algo apuntado en Yo. Lo ve solo su dueño: el calendario de cada grupo no lo lee. Los ingresos se ven sin restar de «Lo tuyo». Si lo personal no carga, los grupos siguen y se avisa.
- El calendario de cada grupo usa ahora los mismos signos: antes el cielo decía «lo paga otra persona» y en el resto de la app dice «está por llegar». Quién paga lo dice la lista.

## Fase 6: diseño, textos y funciones (29/12/2026, Claude)

Sergio pidió la revisión; estas elecciones son de Claude y se deshacen cambiando `es.ts` y `en.ts` (salvo donde se dice).

- **Una palabra para cada cosa.** «Recibo» es lo fijo (luz, alquiler) y «tique», la foto o el PDF de una compra. «Permiso» sustituye a «preaprobación». «Correo» sustituye a «email». La pantalla «Gastos recurrentes» es «Recibos fijos»; el interruptor del formulario sigue siendo «Gasto recurrente», que es como lo pidió Sergio. El servidor conserva sus mensajes: `serverMessages.ts` los traduce al enseñarlos. Los textos legales, el ZIP de datos y la frase cerrada «Falta el recibo» (la valida el servidor) no cambian.
- **Sin «deber» ni «deuda» al hablar de una persona:** «te toca poner», «a tu favor», «Ponen / Reciben». «Nadie debe nada» se queda: es una buena noticia.
- **Tú eres «Tú».** En saldos y paneles nadie lee su nombre en tercera persona: «Marcos te paga».
- **Actividad no repite:** lo que te toca decidir sale arriba y ya no vuelve a salir en «Lo último apuntado».
- **La política de privacidad nombra las finanzas personales y las metas.** Sube `CONSENT_VERSION`, no `OLDEST_VALID_VERSION`: nadie tiene que volver a aceptar. Sigue siendo provisional hasta que la vea un abogado.

## Camino al 10, hilo 0 (30/12/2026)

- **Menú: Grupos · Calendario · «+» · Actividad · Yo** (Sergio, 30/12): corrige el «Inicio · Grupos · + · Saldos · Tú» de su propio encargo. Lo previsto para Inicio va en Grupos y los saldos, dentro del grupo: esto último es lectura de Claude.
- **El céntimo que sobra se decide con el resto en enteros** (`src/domain/split.ts`, Claude). Con decimales, en un empate la app se lo daba a una persona y la base a otra: 0,02 € al 70/10/20 salía 1-0-1 y no 2-0-0. El total siempre cuadraba. Los gastos ya guardados no cambian. Vuelta atrás: revertir ese archivo; `empates.test.ts` se pone en rojo.
- **Los hilos 1 a 9 comparten la rama `camino-al-10`** y se publican cuando Sergio lo diga. El hilo 0 lleva PR propio porque arregla un fallo y no toca ninguna pantalla (Claude).

## Camino al 10, hilo 1: estructura (30/12/2026)

Encargo de Sergio; las elecciones son de Claude salvo donde se dice. Se deshace revirtiendo el commit: sin migraciones.

- **Tres rutas, puntuadas por claridad y simplicidad:** (a) cuatro pestañas por tipo, como estaba, 5; (b) una sola página larga sin pestañas, 7: entierra el acuerdo; (c) pestañas iguales en todos los grupos y un «Más» ordenado, 9. **Elegida la (c)**, con los nombres que propuso Sergio: Gastos, Recibos y Acuerdo.
- **Sustituye a las pestañas distintas por tipo del 29/12.** Había 15 nombres de pestaña repartidos en 8 tipos: lo aprendido en uno no servía en otro. Cada tipo conserva su titular, sus tarjetas y sus partes.
- **No se quita ninguna función; se quitan sitios repetidos.** Los paneles «Saldos», «Informe» y «Presupuesto» eran un resumen con un botón hacia la pantalla de verdad: ahora se va directo. Exportar sale de Saldos y tiene pantalla propia. Las direcciones antiguas (`?ver=…`, `/calendario` del grupo) redirigen.
- **Un solo calendario**, el del menú. La lista de recibos con su mes, su titular y quién paga pasa entera a la pestaña Recibos, que ahora también mira 12 meses hacia delante.
- **«En qué se va» se queda aparte de «Estadísticas»** aunque se parezcan: la primera es gratis y la segunda pide el pase. Donde está la primera, la segunda se abre desde dentro.
- **Yo pierde el símbolo grande** y gana un interruptor. Sergio señaló el logo de relleno el 30/12; sustituye a lo del 29/12.

## Camino al 10, hilo 2: Grupos y grupo (30/12/2026)

Encargo de Sergio; las elecciones son de Claude salvo donde se dice. Se deshace revirtiendo el commit: sin migraciones ni cambios en cómo se calcula el dinero.

- **El titular del grupo pasa a ser tu saldo,** no lo gastado, que baja a la lista. Lo pide Sergio (30/12).
- **«Tus grupos» vuelve a llevar total.** Sergio la quiso limpia y sin total el 29/12; el 30/12 pide saldo neto, total, tu saldo y último gasto. Manda lo más reciente.
- **«Saldar» es la única palabra para liquidar** en botones; en coparentalidad, «Registrar pago», más neutro.
- **«Te deben» y «Alex te debe» sí; «debes» no.** Las frases las escribió Sergio; cuando pagas tú sigue siendo «Te toca».
- **«4 de 6 han pagado» cuenta a quien no tiene nada pendiente.** Solo sale con tres o más personas y nunca en coparentalidad: con dos señalaría a una.
- **La acción de la tarjeta es «Revisar» si hay algo por aceptar** y «Saldar» si no: pagar antes de decidir deja la cuenta a medias.
- **Las cuatro tarjetas de la portada pasan a filas** y las vacías desaparecen. Repaso, informe y saldos siguen en «Más».
- **La portada ya no cambia de mes:** la lista va por meses y «Ver todos» lleva al resto.
- **Los pagos salen en la lista** junto a los gastos: sin ellos, la suma de lo que te afecta no daría tu saldo.
- **Si se pierde la respuesta al decidir, el error solo se calla cuando lo guardado es justo lo que decidiste** (`decisionLanded`). Si el plazo lo aceptó por ti mientras rechazabas, el aviso se queda.

## Camino al 10, hilo 3: nuevo gasto y repartos (30/12/2026)

Encargo de Sergio; las elecciones son de Claude. Se deshace revirtiendo el commit: sin migraciones ni cambios en cómo se redondea.

- **Dos pliegues y nada más:** «Ajustar reparto» y «Fecha, repetir y más». Lo segundo recoge fecha, divisa, nota, repetición, extraordinario y aprobación previa. En escritorio y al editar, el reparto sale abierto: hay sitio y suele ser lo que se cambia.
- **Al fijar la parte de una persona, las que no has tocado se recolocan** en su proporción de partida. Si las has tocado todas, cede la más antigua. Así el total cuadra siempre sin pedir restas.
- **El desglose de ítems se guarda en la nota,** en una línea que empieza por «Desglose:». La base no guarda ítems, y una columna nueva pide migración: hilo 5. Al editar, el gasto se abre como importes fijos, y si cambias el reparto el desglose se quita para que no mienta. En los grupos sin mensajes no se escribe.
- **Los céntimos sueltos de varios ítems se turnan,** en vez de caer siempre en la misma persona.
- **Deshacer dura 8 s y solo sale en gastos nuevos.** Deshacer una edición no devolvería las aceptaciones. Si el gasto ya llegó al grupo, se borra como cualquier otro y queda en el historial: alguien pudo verlo.
- **Sin conexión se guarda el gasto, pero no la foto ni el hijo al que afecta,** y se dice al guardar.
- **La categoría propuesta va con borde discontinuo:** es una propuesta, se cambia con un toque.
- **El error sale junto a «Guardar»,** no dentro de un pliegue cerrado.
- **Descartar o deshacer algo que se está enviando espera al resultado** (`removeQueued`). Si ya llegó, se dice; no se da por deshecho.

## Camino al 10, hilo 4: sistema de diseño (30/12/2026)

Encargo de Sergio; las elecciones son de Claude. Se deshace revirtiendo el commit: sin migraciones.

- **Los botones pasan de noche a azul vivo.** Lo pide el encargo («azul vivo como único acento funcional»). Noche queda para el anillo y el panel héroe.
- **La portada con foto solo vive en este dispositivo,** y lo dice. Compartirla pide un sitio donde guardarla, permisos y moderación, o sea una migración: candidata para el hilo 5. Se borra al cerrar sesión y se redibuja sin los datos de ubicación.
- **El estado del grupo deja de ser una píldora** en la tarjeta (el hilo 2 la puso por encargo): junto a «Saldar» parecía otro botón, y la prueba de este hilo es que nadie dude de qué se toca. La flecha de «Saldar ↗» se queda: la escribió Sergio.
- **Cada tarjeta lleva la «C» con sus cuentas reales.** Sustituye al logo con una barra corrida del 29/12, pero conserva sus colores, amarillo incluido, y su sentido.
- **El «+» se apaga cuando la pantalla ya tiene su botón.** Sigue funcionando.
- **Fuera los símbolos que no medían nada:** cabeceras de Informe, Reglas, Estadísticas, Movimientos, Premium, Acuerdo sin propuesta y Borrar cuenta. Donde se cuenta algo con palabras quedan dos líneas finas.
- **Nuevo grupo pliega divisa, permisos y código.** Lo que está plegado se dice en una línea.
- **Dependencias nuevas:** `@expo-google-fonts/newsreader` (una letra, solo en la entrada) y `expo-image-manipulator`, que es módulo nativo: la próxima versión de Android e iOS hay que compilarla entera.
