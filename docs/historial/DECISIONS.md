# Decisiones del 22 al 24/12/2026

Pasadas aquí el 29/12/2026 sin cambiar el texto. Siguen vigentes salvo que `DECISIONS.md` diga otra cosa más reciente.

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

