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

## Decisiones del 22 al 24/12, en otro archivo

Siguen vigentes. Texto completo en [docs/historial/DECISIONS.md](docs/historial/DECISIONS.md); busca ahí por tema (`grep -n`) antes de tocar uno:

- Película de introducción
- Auditoría del alta y la invitación
- Nivel premium
- Formatos en inglés
- La segunda persona
- Registro comprobable y seguridad
- Borde superior en iPhone
- Aceptar lo que se vio
- Importar y exportar sin inventar cifras
- Frases que prometían de más
- Importar: quién es quién
- Arranque, salidas y seguridad
- Uso diario
- Sin conexión y datos propios
- Infraestructura de confianza
- Primera carga
- Repetir un gasto

## Entrada nueva, «Elegir para qué» (27/12/2026)

- **Se pregunta para qué, no con quién,** y se puede elegir más de uno (folios de Sergio). Cada elección crea su grupo.
- **Fuera «Saltar» y las divisas** (folios de Sergio). Si falla la red sale «Ver mis grupos», para no encerrar a nadie (Claude). La divisa es la del perfil.
- **De entrada, Pareja, Piso y Coparentalidad; el resto en «Más opciones»** (Sergio, 27/12). La cuarta, Finanzas personales, aparece cuando exista.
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
- **Decide Sergio (tarjeta, 28/12): «Movimientos» se oculta hasta que haya un banco conectado.** Detalles de Claude: tampoco se pregunta por el banco al empezar; quien ya estaba en la lista de espera puede salir desde Perfil; las pantallas siguen en su dirección para poder probarlas. Todo vuelve con `BANK_READY` en `src/features/bank/available.ts`; al enlazar el banco (PR 55), que lo decida el interruptor del servidor.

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

## Documentos más ligeros (29/12/2026; ahorrar lo pidió Sergio, los detalles son de Claude)

- Lo antiguo de `DECISIONS.md`, `DISENO.md` y `QA.md` pasa a `docs/historial/`, sin cambiar el texto: los cuatro archivos bajan de 163 a 76 KB. Se revierte deshaciendo el commit.
- Se busca y se lee por apartados, no enteros (`CLAUDE.md`).
