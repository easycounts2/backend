# PROGRESS · easycounts

Seguimiento del prompt «Convertir easycounts en la mejor app global de gastos compartidos» (21/12/2026, versión
final con la sección 3.1 de dirección de diseño). Sustituye al prompt maestro anterior de 8 fases; lo ya hecho con
aquel se ha recolocado aquí. Plan técnico y fechas: [docs/PLAN.md](docs/PLAN.md). Auditoría: [docs/AUDITORIA.md](docs/AUDITORIA.md).

Leyenda: ✅ hecho y probado · 🟡 parcial · ⬜ pendiente · ⛔ bloqueado (necesita a Sergio o a un tercero)

## Plan de lanzamiento · 30 de enero de 2027

Plan de Sergio del 22/12. **Funcionalidades congeladas el 25 de enero.** Después, solo correcciones.
Nada va a revisión de tiendas ni se gasta dinero sin OK expreso de Sergio.

### Semanas

| Semana       | Objetivo                                                       | Estado                                                                                                           |
| ------------ | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 22–28 dic    | Fusionar, desplegar la web y EAS                               | 🟡 Web en producción con todo lo fusionado hasta el PR 24 (22/12). EAS preparado a falta de `eas init` de Sergio |
| 29 dic–4 ene | Prueba con dos personas, cuentas de Apple y Google, legal      | 🟡 Prueba automática con dos personas en verde (22/12, `scripts/e2e`); falta con personas reales                 |
| 5–11 ene     | Monetización, login social, CAPTCHA, pendientes menores        | 🟡 Monetización (PR 10) y CAPTCHA (PR 12) hechos en código, apagados                                             |
| 12–18 ene    | Beta con 20–50 personas, importaciones, 60 fps y accesibilidad | 🟡 Importaciones probadas con archivos de ejemplo (PR 12)                                                        |
| 19–25 ene    | Fichas de tienda y envío a revisión (**necesita OK**)          | 🟡 Borradores en `docs/TIENDAS.md`                                                                               |
| 26–30 ene    | Solo correcciones                                              | ⬜                                                                                                               |

### Hecho (22/12)

- Punto 1:
  - PR 5, 6 y 7 auditados uno a uno y fusionados en main, con CI verde y las 4 pruebas de aceptación.
  - Web en producción: https://easycounts-web.vercel.app, verificada (demo, rutas, conexión a Supabase).
  - PR 8 fusionado: Apple y Google se ocultan hasta que se activen.
- Punto 2 (PR 9):
  - `eas.json` con perfiles internos y cliente de desarrollo.
  - Avisos push activables en Perfil.
  - `docs/MOVIL.md`, con la credencial que falta por función.
- Punto 3 (PR 10):
  - Pase de grupo con interruptor, apagado por defecto.
  - Prueba de 30 días, beta de 90 días y referidos.
  - Webhooks de RevenueCat y Stripe sin desplegar.
  - `docs/MONETIZACION.md`.
- Punto 4 (PR 11):
  - Lista de espera del banco.
  - Comparativa de agregadores en `docs/BANCO_AGREGADORES.md`.
- Punto 5 (PR 12):
  - CAPTCHA activable.
  - Importación de Tricount y Splitwise con archivos de ejemplo.
  - Lectura sin conexión.
  - Borradores legales y fichas de tienda.

### Nivel premium (22/12, noche)

Rama `nivel-premium`, PR 29. Sergio dio el OK para publicarlo después del PR 28. El círculo viaja entre pantallas, el gasto se
reparte arrastrando, los pendientes se aprueban en cadena, y Grupos, Grupo e Invitar están reorganizados. Qué cambia y notas
en DISENO.md §10; pruebas y pendientes en QA.md. Ya incluye el PR 28 y pasa el
recorrido de dos personas. Siguiente: probarlo en un móvil real y hacer la versión nativa del viaje.

### Inventario del 22/12, 19:15 (Madrid)

Repaso de todos los hilos, ramas y PR antes de abrir otro bloque.

**Código.** Todo lo hecho está en `main` y desplegado en https://easycounts-web.vercel.app.

- Abiertos solo este inventario (PR 26) y el PR 27 (guiones de revisión del plató en `scripts/plato/revision.cjs`, no cambia la app); los dos esperan el OK de Sergio. El 14 (de `main` hacia una rama antigua) y el 15 (su contenido entró con el 16) se han cerrado sin fusionar. El 21 se cerró a favor del 20.
- Las ramas se conservan. Solo dos tienen commits fuera de `main`, y ninguno hace falta: `entrada-pelicula`, la versión descartada del PR 21, y `vercel-web`, una primera versión de `vercel.json` que ya se sustituyó.
- Migraciones: las 25 del repositorio están aplicadas en Supabase y no queda ninguna sin aplicar. Las últimas son `pelicula_metricas`, `familia` y `aprobar_entradas`.
- Pruebas: `npm run check` con 325 pruebas, recorrido de dos personas 10/10 y galería de pantallas 99/99 (`GALERIA=1 scripts/e2e/run.sh`).

**Pendiente que no es código.**

| Quién          | Qué                                                                                                                         |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Sergio         | Subir al Drive las portadas de Facebook, X y LinkedIn y la firma con el lema nuevo (Archivos del proyecto › marca/kit-lema) |
| Sergio         | Borrar el repositorio vacío `easycounts2/backend-easycounts` (GitHub pide un código por email)                              |
| Sergio         | `eas init` y cuenta de expo.dev; Apple Developer (gasto: decide); Firebase                                                  |
| Sergio         | Claves de Google, Apple y Cloudflare Turnstile para el inicio de sesión social y el CAPTCHA                                 |
| Sergio         | Dominio definitivo (para passkeys) y activar en Supabase Auth la protección de contraseñas filtradas                        |
| Sergio         | Decidir el verde: #1F5442 (kit, el que usa la app) o #173B33 (instrucciones y película)                                     |
| Sergio y Jorge | Prueba con dos personas reales en móviles físicos y escritorio                                                              |
| Jorge          | Revisión legal y validación de precios del pase                                                                             |

**Pendiente de probar en un móvil real** (desde aquí no se puede): 60 fps, vibración, gesto del círculo, lector de pantalla, icono y pantalla de arranque nativos, punto de millar en Hermes, el alta completa y la película en iPhone, Android y Safari, el vídeo nativo (necesita compilación EAS), y el defecto de la película hacia el segundo 14,9.

**Pendiente de código** (siguientes bloques): transición del círculo entre pantallas (versión nativa), tarjeta para compartir en la compilación EAS.

### Pendiente del punto 5

- ✅ Tarjeta en imagen para compartir el resumen (web con canvas; móvil con `react-native-view-shot`, pendiente de probar en la compilación EAS).
- ✅ Transición del círculo entre pantallas en web (PR 29). ⬜ Versión nativa.
- ⛔ Passkeys: Supabase Auth no las ofrece de serie. Hay que investigar alternativas o dejarlas para después del lanzamiento.

### Migraciones aplicadas en Supabase el 22/12 (OK de Sergio)

| Migración                           | PR  | Qué cambia                                                                        |
| ----------------------------------- | --- | --------------------------------------------------------------------------------- |
| `20261222073909_movil_push`         | 9   | Tabla `push_tokens`, que nadie lee por la API                                     |
| `20261222073942_monetizacion`       | 10  | Precios, interruptor (apagado), pases, referidos; prueba al crear el primer grupo |
| `20261222073950_banco_lista_espera` | 11  | Lista de espera del banco                                                         |
| `20261222120000_pelicula_metricas`  | 20  | Métricas de la película de introducción                                           |
| `20261222170000_familia`            | 23  | Tipo de grupo «Familia»                                                           |
| `20261222170100_aprobar_entradas`   | 23  | Invitaciones: aprobación de entradas                                              |

### Lo que necesitamos de Sergio y Jorge

| Quién          | Qué                                                                                | Fecha límite | Para qué                              |
| -------------- | ---------------------------------------------------------------------------------- | ------------ | ------------------------------------- |
| ✅ Sergio      | Revisar y fusionar PR 9–12 (fusionados con el PR 16 el 22/12)                      | —            | —                                     |
| ✅ Sergio      | OK para aplicar las 3 migraciones (dado y aplicadas el 22/12)                      | —            | —                                     |
| Sergio         | Cuenta de expo.dev, `eas init` y variables en EAS (`docs/MOVIL.md`)                | 28 dic       | Compilaciones internas                |
| Sergio         | Apple Developer Program (99 $/año, es gasto: decide)                               | 30 dic       | iPhone, push en iOS, Entrar con Apple |
| Sergio         | Proyecto de Firebase (gratis) y `google-services.json` en EAS                      | 30 dic       | Push en Android                       |
| Sergio y Jorge | Prueba completa con dos personas reales en móvil y escritorio                      | 4 ene        | Validar el recorrido de la fase 5     |
| Jorge          | Revisión legal de `docs/LEGAL_BORRADORES.md`                                       | 4 ene        | Privacidad y condiciones definitivas  |
| Jorge          | Validar precios y condiciones del pase (`docs/MONETIZACION.md`)                    | 4 ene        | Encender la monetización              |
| Sergio         | Google Cloud (cliente OAuth) y Apple (Services ID) en Supabase                     | 8 ene        | Entrar con Google y Apple             |
| Sergio         | Cloudflare Turnstile: clave pública en Vercel/EAS y secreta en Supabase            | 8 ene        | CAPTCHA                               |
| Jorge          | Cuentas de pagos (App Store, Google Play, RevenueCat, Stripe)                      | 11 ene       | Cobrar el pase                        |
| Jorge          | 4 presupuestos de agregadores bancarios (plantilla en `docs/BANCO_AGREGADORES.md`) | 15 ene       | Elegir banco tras el lanzamiento      |
| Sergio y Jorge | Lista de 20–50 personas para la beta                                               | 11 ene       | Semana de beta                        |
| Sergio         | Exportación real de Tricount                                                       | 15 ene       | Validar la importación                |
| Jorge          | Revisión de fichas y capturas (`docs/TIENDAS.md`)                                  | 20 ene       | Envío a revisión                      |
| Sergio         | **OK para enviar a revisión de tiendas**                                           | 22 ene       | Llegar al 30/01                       |

### Formato de cada informe

Unas pocas líneas: qué hice, qué verifiqué (con enlace), qué viene después y qué necesito.

## Estado por fase

| Fase | Contenido                                       | Estado                                                                                                                                                                                                                                                                                                          |
| ---- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Confianza y suelo competitivo                   | ✅ cerrada el 21/12 salvo lo bloqueado por terceros (avisos push, banco real) y lo parcial anotado abajo (inglés: formatos y errores del servidor; accesibilidad AA completa en fase 5)                                                                                                                         |
| 1    | User-flow perfecto de principio a fin           | ✅ cerrada el 21/12 salvo el registro con passkey, Apple o Google (se deja para la publicación en tiendas, decisión de Sergio del 21/12)                                                                                                                                                                        |
| 2    | Privacidad bancaria y aprobación anti-conflicto | 🟡 todo hecho y probado salvo la monetización (necesita decisión de Sergio y Jorge) ; migraciones aplicadas en Supabase                                                                                                                                                                                         |
| 3    | Identidad, perfección visual y capa dinámica    | 🟡 identidad y capa dinámica hechas; bucle visual completo en las pantallas sin datos; las de grupo con datos reales, solo revisadas en código (falta verlas con Supabase)                                                                                                                                      |
| 4    | Crecimiento, retención y viralidad sana         | 🟡 en curso: sugerencia de categoría, redacción tranquila, estadísticas y resumen, importar Tricount/Splitwise, plantillas de reglas y gastos sin conexión hechos; varias divisas (migración aplicada) y lectura de recibos en el dispositivo hechas; widgets, pase de grupo y referidos bloqueados (ver abajo) |
| 5    | Pruebas, seguridad, cumplimiento y cierre       | 🟡 hecho lo que se puede probar desde aquí (privacidad por rol, aceptación, accesibilidad web, RGPD); falta el recorrido completo con dos personas reales en móvil y escritorio (ver «Fase 5»)                                                                                                                  |

## Fase 0 · checklist

Dinero

- ✅ Reparto a partes iguales, porcentaje, importe fijo y partes, recalculado en cada pulsación; nunca pierde céntimos
  (mayor resto en la app y el servidor rechaza lo que no cuadra).
- ✅ Grupos de tres o más: cada persona tiene su parte.
- ✅ Varios pagadores en un gasto, con aviso de lo que falta o sobra.
- ✅ Liquidación nunca mayor que la deuda (bloqueo en servidor), con método, fecha, revisar, confirmar y deshacer.
- ✅ Liquidación y gasto idempotentes ante doble toque o reintento (clave de cliente única en servidor). Aplicado en Supabase (`20261221150000_fase0_confianza.sql`).
- ✅ Confirmación del pago por quien lo recibe («Lo he recibido» en Saldos). Aplicado.
- ✅ Saldos en servidor solo con gastos aceptados y pagos no anulados; pagos sugeridos mínimos.
- ✅ «Ver cómo se calcula» en Saldos: tu saldo asiento a asiento con la misma regla que el servidor; avisa si la lista no cabe entera.

Aprobación

- ✅ Un gasto no cuenta hasta que lo aceptan las personas implicadas con cuenta; aceptación automática solo como ajuste explícito y visible del grupo.
- ✅ Rechazar exige motivo (app y servidor). Editar vuelve a pendiente (versión +1); borrar es lógico, con motivo, y queda en el historial.
- ✅ Preaprobación de gasto futuro como flujo aparte.

Grupos y cuenta

- ✅ Crear grupo, invitar por enlace, QR y compartir (WhatsApp/email vía hoja del sistema), rol preasignado, caducidad y revocación.
- ✅ Roles (admin, miembro, observador) y miembros sin cuenta (p. ej. un hijo).
- ✅ Perfil, contraseña, consentimientos y borrar cuenta desde Perfil (los asientos compartidos se conservan sin datos personales).
- ✅ Exportar CSV y PDF gratis desde Saldos.
- ✅ Importar CSV (Splitwise, Tricount o propio; fecha, concepto, importe, quién pagó). Reparto igual, guardado idempotente, errores por fila, máx. 500 filas.
- ✅ Recibos con foto o PDF (bucket privado `receipts`, solo miembros del grupo). Aplicado.
- ✅ Gastos recurrentes básicos (semanal, mensual, anual; reparto igual; cada vez entran pendientes y los demás los aceptan; pausar, reanudar sin recuperar lo pasado, borrar sin tocar lo apuntado). Migración `20261221180000_fase0_recurrentes.sql` aplicada el 21/12 (OK de Sergio) y registrada en el historial.
- 🟡 Notificaciones controlables por grupo y tipo: preferencias privadas por grupo (silenciar grupo o 5 tipos) en Ajustes del grupo, y `private.quiere_aviso()` para que el futuro envío las respete. Silenciar no oculta lo pendiente en Actividad. Migración `20261221200000_fase0_avisos.sql` aplicada el 21/12 (OK de Sergio) y registrada en el historial. El envío push real sigue bloqueado (punto 5 de Bloqueos).
- ✅ Capa bancaria intercambiable (`src/features/bank`) con proveedor de demostración siempre marcado «MODO DEMO»: consentimiento eligiendo cuentas una a una, sincronizar, renovar a los 180 días (aviso 14 días antes), desconectar (borra todo del dispositivo), bandeja privada, ocultar y compartir con vista previa exacta (concepto saneado sin tarjeta, IBAN ni referencias), reparto a partes iguales y «Deshacer» 30 s. Sin gestos que compartan solos.
- 🟡 Inglés: toda la interfaz traducida (`src/i18n/en.ts`), se elige por el idioma del móvil o navegador y el castellano es el idioma por defecto. Una prueba obliga a que los dos idiomas tengan las mismas claves. Desde el 22/12 los importes («€1,234.50»), porcentajes («42%»), horas y CSV siguen el idioma; las fechas son día/mes/año en los dos. Pendiente: mensajes de error que vienen del servidor (siguen en castellano), textos nativos de permisos de iOS y Android, y revisión legal de las condiciones y la privacidad en inglés.
- ✅ Escritorio y modo oscuro: navegación lateral a partir de 1024 px, contenido centrado a 560 px; tema Como el móvil/Claro/Oscuro en Perfil (se guarda en el dispositivo); contraste AA (4,5:1) comprobado por prueba en 14 pares de colores de ambos temas; indicadores de carga y interruptores con colores de marca. Probado en web a 1280 px y 390 px.
- 🟡 Accesibilidad: axe WCAG 2.0/2.1 A y AA sin incidencias en las 21 pantallas con datos, en móvil y escritorio, en claro y oscuro (22/12). Pendiente: lector de pantalla en un móvil real, que axe no sustituye.

## Fase 2 · checklist

Banco privado

- ✅ Bandeja privada con sugerencias transparentes: por regla propia o aprendidas de lo que ya compartiste; se pueden descartar o apagar. Las reglas viven solo en el dispositivo.
- ✅ Compartir selectivo con vista previa exacta (fase 0) y «Compartir siempre así».
- ✅ Reglas por comercio, categoría e importe con modo «sugerir» o «compartir solo». Lo automático nunca es retroactivo, se puede deshacer y lo deshecho no se vuelve a compartir.

Motor de reglas anti-conflicto (servidor; `20261221232900_fase2_enums` y `20261221233000_fase2_reglas`, aplicadas el 21/12 con OK de Sergio)

- ✅ Modos por categoría e importe: preaprobado, pedir permiso, solo informar y urgente con recibo después.
- ✅ Plazos de decisión (1–30 días, por grupo) y de recibo en urgentes; vencido el recibo, pasa a pedir permiso.
- ✅ Silencio pactado solo si lo registran todas las personas con cuenta; aprueba por silencio de forma visible.
- ✅ Pedir información sin rechazar, responder, disputar lo informado y retirar la disputa; historial de mensajes en cada gasto.

Acuerdos del grupo (`20261221234500_fase2_presupuesto`, aplicada el 21/12 con OK de Sergio)

- ✅ Hijos del grupo y asignar hijo a un gasto.
- ✅ Reparto pactado por categoría y/o hijo (debe sumar 100 %); el formulario de gasto lo propone y se puede cambiar.
- ✅ Presupuesto mensual total o por categoría, con aviso al 80 %.
- ✅ Cierre de mes con foto (totales por categoría, hijo y persona, saldos) y huella SHA-256 verificable.

Liquidación

- ✅ Raíl local sin mover dinero: importe y concepto para copiar en la app del banco (Bizum o transferencia), y «Pedir el pago» con móvil de Bizum o IBAN validado, guardados solo en el dispositivo. Confirmación bilateral ya existente («Lo he recibido»). Bizum no ofrece enlace público para iniciar pagos desde otra app.

Informe legal y mediador (`20261221235500_fase2_mediador`, aplicada el 21/12 con OK de Sergio)

- ✅ Informe de un periodo con todo el historial (también borrados y rechazos con motivo, mensajes, pagos y anulaciones), guardado con huella SHA-256, verificable y exportable a PDF.
- ✅ Acceso de solo lectura para mediador o abogado: 1–30 días, solo se activa cuando lo aprueban todas las personas con cuenta (no observadoras), cualquiera lo revoca, el enlace se muestra una vez (solo se guarda su hash) y cada consulta queda registrada. Vista pública en `/mediador/<token>`.
- ⚠️ No es asesoramiento legal: la validez del informe ante un juzgado depende del caso; conviene que un profesional revise el formato antes del lanzamiento.

Monetización

- ⬜ Por familia o grupo con prueba larga sin tarjeta y exenciones. No se ha construido: requiere decidir precios, duración de la prueba, exenciones y proveedor de cobro (Sergio y Jorge). Nada cobra ni pide tarjeta hoy.

## Fase 3 · checklist

Identidad

- ✅ Símbolo de círculo partido (pino arriba, melocotón abajo) y nombre «easycounts» en minúsculas y negrita (`Wordmark`) en bienvenida, acceso y registro; símbolo arriba del lateral de escritorio.
- ✅ Nota de marca: el prompt pide el punto de la «i» en melocotón, pero «easycounts» no tiene «i». El melocotón vive en la mitad inferior del símbolo; no se ha inventado otra marca.
- ✅ Títulos grandes y en negrita (display 36, título 28, encabezado 19, Onest Bold); etiquetas pequeñas en mayúsculas con tracking; tarjetas blancas de 22 px con borde fino; iconos de línea de una sola familia; barra inferior estilo iOS.
- ✅ Auditoría de código: ningún color, peso de letra, radio o indicador fuera de `src/theme` y `src/components/ui`.

Capa dinámica (todo respeta «reducir movimiento» con `useMotionAllowed`)

- ✅ Botones que se hunden al pulsar (escala 0,97 y muelle al soltar).
- ✅ Símbolo animado: las mitades se separan y se juntan en estados vacíos, en cada paso de la bienvenida y al registrar un pago.
- ✅ Contadores de saldo honestos (`AnimatedAmount`): al montar enseñan ya el valor real, solo cuentan al cambiar, nunca cruzan el cero, céntimos enteros y monótonos, el lector de pantalla oye el valor final (pruebas en `countUp.test.ts`).
- ✅ Esqueletos con la forma de las tarjetas en Grupos, Actividad y la lista de gastos del grupo.
- ✅ Avisos breves con acción (`Toast`): «Copiado» en Liquidar y «Deshacer» al ocultar un movimiento.
- ✅ Listas que se recolocan con suavidad (grupos, «Por decidir» al aceptar) y barras de presupuesto que se dibujan.
- ✅ Cada gesto tiene alternativa con toque (no hay gestos sin botón).
- 🟡 60 fps: animaciones en el hilo de UI con Reanimated 4 salvo el contador (JS, 480 ms); sin medir en un móvil real.

Bucle visual por sección (móvil 390×844 y escritorio 1280×800, claro y oscuro, export web)

- ✅ Navegación y estructura. Arreglado: las pestañas montadas justo al entrar se quedaban cargando para siempre (`useFocusLoad` carga también al montar).
- ✅ Acceso, bienvenida, demo y onboarding.
- ✅ Movimientos (modo demo) y Actividad vacía.
- ✅ Perfil y editar perfil. Arreglado: nombre «—» y avatar con un punto cuando no hay nombre.
- ✅ Grupos con datos, Aprobar, Ajustes, hojas y borrado de cuenta: capturados con datos en móvil y escritorio (22/12, `GALERIA=1 scripts/e2e/run.sh`, 21 pantallas por tamaño). Falta verlos en un móvil físico.

## Fase 4 · checklist

- ✅ Categoría sugerida al escribir el concepto: dice por qué («la última vez que apuntaste «luz» elegiste Casa» o «porque el concepto dice «mercadona»»), nunca elige sola, aprende solo en el dispositivo y se apaga en Perfil (al apagarla se borra lo aprendido).
- ✅ Ayuda de redacción tranquila (sin IA, local): frases de arranque al rechazar, preguntar, discutir o responder, y aviso si el texto suena a reproche, grita o lleva «!!». Se puede ignorar.
- ✅ Estadísticas del grupo por mes: total aceptado con contador, pendientes aparte, por categoría (porcentajes que suman 100), quién pagó y tendencia de 6 meses.
- ✅ Resumen mensual para compartir sin datos sensibles: número de gastos y categorías principales en %, sin importes, nombres, conceptos ni nombre del grupo (prueba).
- ✅ Importar desde Tricount y Splitwise además del CSV propio; se saltan los pagos entre personas. 🟡 Formatos montados según su exportación conocida; falta probar con un archivo real de cada app.
- ✅ Plantillas orientativas de reglas por tipo de grupo (piso, pareja, viaje, coparentalidad, amigos), con aviso de que no son asesoramiento legal; aplicar dos veces no duplica.
- ✅ Sin conexión: un gasto nuevo se guarda en el móvil y se envía solo (al volver a la app y cada 30 s), en orden y con la misma clave, así que nunca se duplica; no cuenta en el saldo hasta enviarse; los rechazos del servidor se enseñan con su motivo y se descartan a mano. Cambiar o borrar gastos sigue necesitando conexión. 🟡 Lectura sin conexión (ver lo último cargado) pendiente.
- ✅ Varias divisas con tipo fechado: tipo del BCE del día vía Frankfurter o escrito a mano; el importe del grupo se calcula y no se escribe. Migración `20261222000000_fase4_divisas.sql` con prueba SQL (80 £ × 1,1925 = 95,40 €; rechaza importes que no cuadran, fecha futura, misma divisa), aplicada y registrada el 21/12 con OK de Sergio. Política de privacidad actualizada.
- ✅ Lectura de recibos (OCR) con desglose, EN EL DISPOSITIVO (decisión de Sergio, 21/12): «Leer un recibo» en el alta de gasto. iOS con Apple Vision y Android con ML Kit (expo-text-extractor, necesita compilación de desarrollo con EAS; en Expo Go la opción no aparece); web con tesseract.js en el navegador (descarga una vez el motor y el modelo de jsDelivr; la imagen no sale). `receipt.ts` propone importe, concepto, fecha y líneas solo si se leen con claridad; «Repartir por líneas» asigna cada línea a una persona y reparte lo compartido y la diferencia sin perder céntimos (importes exactos). La foto se adjunta como recibo solo si se deja marcada. Probado: pruebas unitarias y tesseract real sobre un tique sintético (lee comercio, fecha, total 16,55 y 4 líneas). Pendiente: probar con tiques reales y en un móvil con compilación EAS.
- ⛔ Widgets y atajos: necesitan compilación nativa (EAS) y no se pueden probar desde aquí; van con la publicación en tiendas.
- ⛔ Pase de grupo y referidos con recompensa: dependen de la monetización (decisión de Sergio y Jorge). Compartir el enlace de invitación ya existe; el enlace de aprobación sin cuenta ya está (invitado).

## Fase 5 · checklist

- ✅ Avisos del asesor de Supabase revisados (21/12): las funciones SECURITY DEFINER son el diseño (toda escritura pasa por ellas y cada una comprueba permisos); `product_events` sin políticas es a propósito (nadie la lee por la API); los avisos de «acceso anónimo» son por el invitado sin cuenta y la prueba de privacidad demuestra que solo ve su grupo.
- ✅ Rendimiento: 18 claves ajenas sin índice y `split_presets` sin clave primaria → migración `20261222010000_fase5_indices.sql` con prueba (`fase5_indices_test.sql`). APLICADA el 22/12 a las 00:31 (OK de Sergio) y registrada: 0 claves ajenas sin índice, 0 tablas sin clave primaria.
- ✅ Privacidad con dos usuarios de cada rol: `fase5_privacidad_test.sql` (propietario, admin, dos miembros, dos observadores y dos invitados por grupo, más una persona sin grupo y sin sesión). Lee la lista de tablas del catálogo: una tabla nueva sin regla hace fallar la prueba. Comprobado que detecta una fuga si se abre una política.
- ✅ Pruebas de aceptación innegociables seguidas, en un mismo grupo y contra el servidor: `fase5_aceptacion_test.sql`.
- ✅ Accesibilidad web: `scripts/a11y-web.cjs` (axe-core, WCAG 2.1 A y AA, más reflujo a 320 px). 11 pantallas sin incidencias en claro, oscuro y 320 px tras corregir: título y `lang` del documento (`+html.tsx`), `aria-checked` en las opciones. Letra grande hasta el 200 % (títulos 150 %).
- 🟡 Lector de pantalla en el móvil (VoiceOver y TalkBack): etiquetas, roles y estados revisados en código y en la web; falta pasarlo en un móvil real.
- ✅ RGPD: «Descargar mis datos» (solo tus filas, nunca las de otras personas), borrado en tres toques, derechos con respuesta en un mes y AEPD en la política, minimización de datos de hijos y salud (solo nombre o apodo; aviso en la pantalla de hijos y en la política).
- ✅ PSD2/AISP preparado: el consentimiento caduca a los 180 días con aviso en los últimos 14 (`src/features/bank/rules.ts`, con prueba). Sin banco real (bloqueo 4).
- ✅ Sesión: tokens en almacenamiento seguro del móvil, bloqueo con Face ID/huella opcional, el servidor rechaza a quien no tiene sesión o no es del grupo (pruebas SQL).
- 🟡 Cifrado: en tránsito (HTTPS) y en reposo (Supabase cifra los discos); los datos de cobro y las reglas del banco no salen del dispositivo. No hay cifrado de extremo a extremo de los gastos: el servidor necesita leerlos para calcular saldos.

## Pruebas de aceptación innegociables

Están en [QA.md](QA.md), con el registro de cada verificación.

## Fallos conocidos de la demo y su estado en la app Expo

| Fallo                                                                     | Estado                                                                                                 |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| La liquidación registraba el doble                                        | ✅ El servidor rechaza pagos mayores que la deuda. Falta idempotencia (arriba)                         |
| Porcentaje e importe fijo no funcionaban                                  | ✅                                                                                                     |
| Grupo de tres repartido como «tú contra el resto»                         | ✅                                                                                                     |
| Deslizar compartía al instante                                            | ✅ Compartir siempre pasa por confirmación con grupo, vista previa y «Deshacer» 30 s                   |
| Rechazar anunciaba un motivo nunca pedido                                 | ✅                                                                                                     |
| Privacidad prometía desconectar el banco sin controles                    | ✅ «Desconectar banco» real en Movimientos (revoca y borra del dispositivo)                            |
| Sesión simulada afirmaba Face ID sin configurarlo                         | ✅ El bloqueo con Face ID/huella solo aparece si el usuario lo activa                                  |
| Faltaban crear grupos, invitar, alta manual, categorías, exportar, perfil | ✅ Hechos. Recibos, preferencias de avisos y escritorio hechos; avisos push y estadísticas: pendientes |

## Máquina de creatividad (rama diseno-creatividad)

Detalle completo en `DISENO.md` (auditoría, rutas, tokens, catálogo de transiciones, descartes) y `docs/CONTENIDO.md` (plantillas y 30 piezas). Capturas en `capturas/diseno/antes` y `capturas/diseno/despues`.

| Fase                          | Estado                                                                                                                                                         |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auditoría visual sin cambios  | Hecha (16 capturas)                                                                                                                                            |
| Tokens de diseño y movimiento | Hechos: duraciones, 4 curvas con nombre, muelle del clímax, distancias del círculo                                                                             |
| Momentos firma                | Apertura, reparto vivo, sello con cuentakilómetros, clímax «al día», modo discreto, resumen del mes, vacíos                                                    |
| Pantalla por pantalla         | Nuevo gasto, detalle, liquidar, grupo, estadísticas, perfil, bienvenida y demo interactiva. Las de grupo no se pueden capturar con datos desde el contenedor   |
| Catálogo de transiciones      | Documentado. Pendiente: elemento compartido entre pantallas (sin soporte estable en web)                                                                       |
| Sistema de contenido          | 5 plantillas grabables desde la demo y 30 piezas. Pendiente: tarjeta PNG (necesita módulo nativo y EAS)                                                        |
| Auditoría final               | 7 pruebas del criterio de salida pasadas en web; axe AA sin incidencias; versión con «reducir movimiento» probada. Pendiente: 60 fps y vibración en móvil real |

## Decisiones

Están en [DECISIONS.md](DECISIONS.md).

## Bloqueos (necesitan a Sergio o a terceros)

1. ⛔ Enlaces universales: Team ID de Apple y huella SHA-256 de Android.
2. ⛔ Inicio de sesión con Google y Apple, passkeys y emails en castellano (configuración en Supabase y en las consolas de Google y Apple).
3. ✅ Invitado que aprueba sin cuenta: resuelto el 21/12. CAPTCHA preparado en el PR 12; falta la clave de Turnstile (Sergio).
4. ⛔ Banco real: proveedor AISP autorizado en Europa (y agregador en EEUU), contrato y credenciales. Para enchufarlo: implementar `BankProvider` (`src/features/bank/types.ts`) con el flujo de redirección del proveedor, guardar movimientos en el servidor con acceso solo del dueño (tabla con RLS por usuario) y cambiar `getProvider()` en `src/features/bank/hooks.ts`.
5. ⛔ Notificaciones push reales: cuenta de Expo/EAS y credenciales de Apple y Google.
6. ⛔ Textos legales: revisión por un profesional antes del lanzamiento.
7. ✅ Migración de índices aplicada el 22/12 (OK de Sergio).

## Métricas instrumentadas

Regla: sin importes, conceptos ni datos personales. Catálogo cerrado en `src/lib/analytics/catalog.ts` (lo que no está ahí no se guarda); cada propiedad es de lista cerrada, sí/no o tramo de duración. Prueba que descarta importes, conceptos, emails e ids.

- **Permiso:** desactivadas por defecto. Casilla opcional al registrarse (email, Apple/Google) e interruptor en Perfil. Retirarlo borra la cola y el identificador.
- **Identificador:** aleatorio por instalación, sin relación con la cuenta.
- **Destino:** función `registrar_eventos` (lotes de 50) y tabla `product_events` sin usuario ni grupo, que nadie lee desde la app; se borran a los 13 meses (`private.purgar_eventos`). Migración `20261221220000_fase1_metricas.sql` con prueba SQL; **aplicada el 21/12 (OK de Sergio)** y registrada en el historial: RLS activa, anon solo puede llamar a la función, nadie lee ni inserta en la tabla. Si no hay red, los eventos esperan en el dispositivo (máx. 200).
- **Limitación honesta:** como el permiso se pide en el registro, no se puede medir el abandono del registro ni la visita a la landing desde la app. Para eso harán falta cifras agregadas del servidor (altas iniciadas frente a confirmadas) o la analítica de la web pública.

| Etapa                  | Evento                                                                                                              | Dónde                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| 4.1 Descubrimiento     | `welcome_viewed` (idioma)                                                                                           | Bienvenida                   |
| 4.2 Registro           | `signup_completed` (método, tramo de tiempo)                                                                        | Registro con email           |
| 4.4 Grupo e invitación | `group_created` (plantilla, primero), `invite_shared` (canal, rol), `invite_accepted`                               | Nuevo grupo, Invitar, Unirse |
| 4.5 Primer gasto       | `expense_created` (primero, reparto, uno o varios pagadores, origen, tramo de tiempo)                               | Nuevo gasto                  |
| 4.9 Aprobación         | `expense_decided` (aceptado/rechazado, primero)                                                                     | Detalle del gasto            |
| 4.11 Liquidación       | `settlement_recorded` (método, tramo de tiempo), `settlement_confirmed`                                             | Liquidar, Saldos             |
| 4.12 Retención         | `app_opened` (como mucho uno al día)                                                                                | Al entrar                    |
| 4.14 Exportación       | `export_done` (formato, tramo de tiempo)                                                                            | Saldos                       |
| 4.15 Baja              | `account_deleted`                                                                                                   | Borrar cuenta                |
| 4.3 Película           | `intro_started`, `intro_completed`, `intro_skipped` (metraje o nativa, repetida, segundo del salto)                 | Empezar, Perfil              |
| 4.3 Onboarding         | `onboarding_answered` (paso, respuesta, saltada), `onboarding_completed` (plantilla, todo saltado, tramo de tiempo) | Empezar                      |

## Ideas futuras (fuera de alcance)

Chat general, calendario de custodia completo, asesoramiento legal, mediación dentro de la app, tarjetas, préstamos y cuenta conjunta.

## Registro

- **21/12 · Grupos, invitaciones y roles** aplicados en Supabase; tipos regenerados.
- **21/12 · Gastos, aprobación, saldos y pagos.** Migración `20261221120000_fase3_gastos.sql` aplicada (OK de Sergio). Exportar CSV y PDF. Actividad con lo que te toca decidir. Textos legales ajustados a lo que la app hace hoy.
- **21/12 · Varios pagadores** en el formulario de gasto.
- **21/12 · Prompt «mejor app global» incorporado.** PROGRESS.md reorganizado por sus fases 0–5. Marca visible «easycounts» y eslogan nuevo.
- **21/12 · Confianza en el dinero.** Migración `20261221150000_fase0_confianza.sql`: gastos y pagos idempotentes, confirmación del pago por quien lo recibe y recibos en Storage. Pruebas SQL nuevas en verde; 97 pruebas de la app en verde. Aplicada en Supabase el 21/12 (OK de Sergio) y registrada en el historial.
- **21/12 · Movimientos (modo demo).** Capa bancaria intercambiable, bandeja privada y compartir con vista previa y deshacer. 106 pruebas de la app en verde; export web con las rutas nuevas.
- **21/12 · Importar CSV** desde Saldos: lector con detección de separador y cabeceras en español e inglés, revisión antes de guardar y reintento sin duplicados. 110 pruebas de la app en verde.
- **21/12 · Gastos recurrentes.** Migración `20261221180000_fase0_recurrentes.sql` con prueba SQL (100 € entre 3 al céntimo, sin duplicados al generar dos veces, pendiente hasta aceptar, fin de mes 31→28→31, pausa, nadie de fuera la ve). Pantalla «Gastos recurrentes» en el grupo. 110 pruebas de la app en verde. Aplicada en Supabase el 21/12 (OK de Sergio): 4 funciones, tabla con RLS, anon sin acceso.
- **21/12 · Avisos por grupo y tipo.** Migración `20261221200000_fase0_avisos.sql` con prueba SQL (por defecto todo activo, silenciar tipo o grupo, privacidad entre miembros). Tarjeta «Avisos» en Ajustes del grupo. 112 pruebas de la app en verde. Aplicada en Supabase el 21/12 (OK de Sergio): tabla con RLS (solo las propias), anon sin acceso, la app no puede llamar a quiere_aviso.
- **21/12 · Escritorio y modo oscuro.** Navegación lateral en pantallas anchas, selector de tema en Perfil, prueba de contraste WCAG para los dos temas, `Spinner` con color de marca en vez del azul de serie. 141 pruebas de la app en verde.
- **21/12 · Prompt en PDF.** Sergio lo envió en PDF; comparado con el mensaje de las 11:21 (secciones 1–8, 3.1 y prompts auxiliares, objetivos numéricos y pruebas innegociables): es el mismo texto. Este PROGRESS.md sigue siendo la referencia.
- **21/12 · Inglés.** Traducción completa de la interfaz, selección por idioma del dispositivo, prueba de paridad de claves. Probado en web con navegador en inglés. 145 pruebas de la app en verde.
- **21/12 · Fase 0 cerrada.** Dinero, aprobación y privacidad con pruebas SQL y de app en verde; 4 migraciones de fase 0 aplicadas con OK de Sergio. Siguiente: fase 1 (user-flow medible).
- **21/12 · Fase 1: métricas con permiso.** Catálogo cerrado, limpieza de propiedades, permiso opcional (registro y Perfil), identificador aleatorio de dispositivo, cola local y eventos en registro, grupo, invitación, gasto, aprobación, liquidación, exportación, apertura y baja. Política de privacidad actualizada (es/en). 159 pruebas de la app en verde.
- **21/12 · Fase 1: onboarding.** Tres preguntas saltables (con quién, reparto, manual o banco) al entrar sin grupos; abre «Nuevo grupo» con plantilla, aprobación previa en coparentalidad y nombre sugerido (vacío = nombre sugerido). Migración de métricas aplicada en Supabase (OK de Sergio). 167 pruebas de la app en verde.
- **21/12 · Fase 1: demo sin registro.** Desde la bienvenida: piso de ejemplo marcado «DEMO · datos inventados», con la promesa de 4.1, saldo en lenguaje humano, un gasto pendiente que no cuenta, reparto al céntimo y pagos mínimos calculados con las mismas reglas de la app (prueba). 171 pruebas de la app en verde.
- **21/12 · Fase 1: permisos en el momento.** Al abrir la app no se pide nada (ni contactos, ni avisos, ni banco); Face ID solo si se activa en Perfil. Fotos de recibo y de perfil: se quitó la petición de permiso previa porque el selector del sistema no la necesita (iOS 11+ y Android); texto de permiso de iOS corregido para cubrir recibos. Cámara y micrófono desactivados.
- **21/12 · Fase 1: estados.** Revisadas las 38 pantallas: Saldos, Liquidar, Recurrentes, Preaprobaciones e Importar podían quedarse cargando para siempre si el grupo no cargaba; ahora usan `LoadState` (cargando → fallo con reintentar y volver). Microcopy revisado: sin palabras de culpa (deudor, moroso, exigir…); el tono neutro ya estaba aplicado.
- **21/12 · Fase 1: vista previa del saldo.** En «Nuevo gasto», antes de guardar: «Cuando lo acepten, te deberán X más» o «deberás X más», con la misma regla de reparto (prueba con 90 € a medias = 45 € y 84,20 € entre tres). 174 pruebas de la app en verde.
- **21/12 · Fase 1 cerrada.** Métricas con permiso (aplicadas), demo sin registro, onboarding de 3 preguntas, grupo con plantilla y nombre sugerido, fotos sin permiso previo, estados de carga y fallo en todas las pantallas de grupo y vista previa del saldo. Bloqueado: invitado sin cuenta y passkey/Apple/Google (Bloqueos 2 y 3). Siguiente: fase 2.
- **21/12 · Invitado sin cuenta.** «Ver y aprobar sin cuenta» en el enlace de invitación (sesión anónima). En el servidor, un invitado solo puede unirse, aceptar o rechazar con motivo lo que le toca y borrar su acceso; crear grupos, gastos, pagos, invitaciones o recibos se rechaza (prueba SQL). Aviso de invitado en Grupos y Perfil y pantalla «Crea tu cuenta», que conserva grupos y decisiones. Aplicado y activado el 21/12 con OK de Sergio; probado en vivo.
- **21/12 · Fase 2 (casi cerrada).** Motor de reglas aplicado; reglas para compartir desde el banco; hijos, reparto pactado, presupuesto y cierre de mes; raíl local de liquidación; informe legal con huella y acceso de mediador aprobado por todos. 207 pruebas de la app y 12 archivos de pruebas SQL en verde (también en modo una transacción, como el editor de Supabase). Las dos migraciones se aplicaron el 21/12 con OK de Sergio y están registradas. Pendiente: la decisión de monetización.
- **21/12 · Fase 3: identidad y movimiento.** Tipografía en negrita, tarjetas de 22 px, `Wordmark`, símbolo animado, botones con respuesta, esqueletos, avisos con deshacer, contador honesto, listas y barras animadas, todo con «reducir movimiento». Arreglado un fallo de carga infinita en las pestañas al entrar. 211 pruebas de la app en verde.
- **21/12 · Fase 4 (en curso).** Sugerencia de categoría, redacción tranquila, estadísticas y resumen para compartir, importar desde Tricount y Splitwise, plantillas de reglas y bandeja sin conexión. 235 pruebas de la app en verde.
- **21/12 · Fase 4: divisas y recibos.** Migración de varias divisas aplicada (OK de Sergio, 19:13) y registrada. Lectura de recibos en el dispositivo con reparto por líneas. 249 pruebas de la app en verde.
- **21/12 · Fase 5.** Privacidad con dos usuarios de cada rol (17 personas × 26 tablas), aceptación innegociable seguida en el servidor, accesibilidad web AA sin incidencias, «Descargar mis datos», borrado en tres toques y política con plazos. 252 pruebas de la app y 16 archivos SQL en verde. Migración de índices aplicada el 22/12. Pendiente: el recorrido con dos personas reales en móvil.
- **21/12 · Máquina de creatividad.** Máquina de creatividad en la rama `diseno-creatividad`. Círculo partido como componente vivo (`src/components/brand`), cuentakilómetros, modo discreto, vibraciones, demo interactiva. Nueva dependencia: expo-haptics (necesita compilación EAS para vibrar en nativo).
- **22/12 · Plan de lanzamiento.** PR 5–8 fusionados y web en producción verificada. PR 9 (EAS y push), 10 (monetización apagada), 11 (lista de espera del banco y comparativa AISP) y 12 (CAPTCHA, importación real, sin conexión, legal y tiendas) en borrador con CI. 3 migraciones escritas sin aplicar.
- **22/12 · Película de introducción** integrada tras el registro y en Perfil (`DISENO.md` §9). Llega a la pantalla nueva «Crear mi primer grupo» (`/primer-grupo`). Dependencias nuevas: `expo-video` y `expo-asset` (hace falta una compilación nueva de EAS). Migración `20261222120000_pelicula_metricas.sql`, aplicada al fusionar el PR 20.
- **22/12 · Auditoría del alta y la invitación:** película de 13,4 s, círculo continuo desde el registro, primer grupo en dos pasos, tipo «familia», permisos opcionales fuera del registro e invitaciones con caducidad y aprobación (`DISENO.md` §9). Migraciones `20261222170000_familia.sql` y `20261222170100_aprobar_entradas.sql`, aplicadas al fusionar el PR 23 (OK de Sergio) y comprobadas en la lista de migraciones de Supabase. Falta probar el alta completa en un iPhone real y en producción con dos cuentas.
- **22/12 · La segunda persona (publicado el 23/12, PR 30).** Entrar con un campo y un botón, los dos móviles se ponen al día solos y cinco fallos corregidos, uno de ellos bloqueante en producción (`DISENO.md` §11). **Bloque sin cerrar:** falta la prueba con dos personas reales y cronómetro (`docs/PRUEBA_DOS_PERSONAS.md`). Bloqueado: enlaces universales, por el Team ID de Apple y la huella de Android.
- **23/12 · Registro comprobable, seguridad y uso a solas (PR 31, se publica al fusionarlo; OK de Sergio el 23/12).** Cada gasto, decisión y pago queda encadenado con la hora del servidor y con todas sus versiones. El informe sale en PDF, CSV y archivo de datos con el mismo número y huella, y cualquiera lo comprueba en `/verificar` sin cuenta. Pantalla de seguridad, salida rápida, grupo sin mensajes y llevar las cuentas sin invitar a nadie. Dos fallos de producción corregidos: «Todo el historial» no generaba el informe y el PDF de la web imprimía la pantalla. Las migraciones `20261223083823_registro_encadenado` y `20261223091000_sin_mensajes` están aplicadas y comprobadas en producción (la segunda desde el editor SQL). **Falta:** probar con sesión iniciada en producción, revisión legal de los textos, y probar imprimir en Safari y en un iPhone real. Aplazado: sello de tiempo cualificado.
- **23/12 · Borde superior en iPhone.** La franja difuminada sobre la hora venía de iOS 26, que no encontraba el color de la app. Corregido y comprobado en Chrome con las reglas de WebKit; falta verlo en un iPhone real.
