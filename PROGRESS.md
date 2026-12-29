# PROGRESS · easycounts

Solo el estado de hoy. Decisiones en [DECISIONS.md](DECISIONS.md), evidencia en [QA.md](QA.md), historial hasta el 22/12 en `git show 967dbed:PROGRESS.md`.

**Actualizado:** 29/12/2026 · **Fase:** preparar enero. Funcionalidades cerradas salvo la ruta crítica.

## Estado

- `main` = producción: https://easycounts-web.vercel.app. PR 1–50 cerrados. Lo último publicado (24/12): PR 50, marcar un gasto como recurrente; PR 44, la web abre sin conexión y «Descargar mis datos» sale completo; PR 43, buscar gastos, aceptar varios, recurrentes por porcentaje, recibos en PDF, cambiar el correo, idioma, tareas de cada noche y `docs/MARCHA_ATRAS.md`; PR 46, textos del informe; PR 42, arranque sin bloqueos, salidas, ayuda, borrado de cuenta público y cabeceras de seguridad; PR 45, importar archivos de Splitwise en español y nombres con apellido (el PR 41 salió solo con documentos). Del 23/12: PR 40, importar sin inventar cifras y listas completas; PR 38, preaprobación devuelta al editar; PR 33, aceptar solo lo que se vio; PR 34, borde superior liso en iPhone; PR 32, sistema de trabajo y CI; PR 35, compartir desde Estadísticas y flecha de volver fija.
- Supabase: 43 migraciones aplicadas, comprobado el 27/12, las mismas que hay en el repo. Límites de uso encendidos el 27/12. `pg_cron` corre `easycounts-diarias` a las 03:15 UTC, sin fallos desde el 25/12. Probado en producción el 27/12 con dos personas y datos inventados: gasto, aceptación, pago y confirmación (`QA.md`). Falta en móviles reales y con dos cuentas de correo. Funciones de cobro y `bandeja` sin desplegar, y cobro apagado.
- Falta del PR 34: verlo en un iPhone real con la app instalada.
- Falta del PR 31: probarlo con sesión iniciada en producción, imprimir en Safari y en un iPhone real, y revisión legal de sus textos.
- Falta del PR 33: un móvil real y aceptar un gasto con sesión iniciada en producción.
- Falta de los PR 42 y 45: probarlos con sesión iniciada en producción, un iPhone real y archivos reales de Tricount y Splitwise.
- Falta del PR 43: un móvil real, un cambio de correo de verdad y la primera noche de `pg_cron`.
- Falta del PR 44: abrir la web instalada sin conexión en un iPhone real.
- PR 47, `infra-confianza`: 13 fallos de seguridad, dinero y borrado reproducidos y cerrados, bandeja de salida, límites, vigilancia y copias. Base aplicada el 24/12 con el OK de Sergio; la web, al fusionarlo. Falta probarlo con sesión iniciada en producción (`docs/RIESGOS.md` dice qué sigue abierto).
- PR 50, marcar un gasto como recurrente al apuntarlo o desde su ficha: base aplicada el 24/12 (`20261224141500_repetir_un_gasto`) con el OK de Sergio; la web, al fusionarlo. Falta probarlo con sesión iniciada en producción y en un móvil real.
- PR 54, edad y prueba de aceptación: base, web y exigencia encendida el 27/12 con el OK de Sergio. Falta un alta hecha por una persona en producción. Es el primero de los cuatro bloques de arreglos legales.
- PR 56, contar sin preguntar pide el sí de todas las personas con cuenta: base, web y exigencia encendida el 27/12 con el OK de Sergio (`docs/OPERACION.md` §7). Falta que dos personas con cuenta lo acuerden en producción. Segundo bloque. El 27/12 se encontraron allí dos fallos: la pantalla pedía datos sin parar y quien entró sin cuenta no podía aceptar. Arreglados en la rama `acuerdo-invitados`, sin publicar.
- PR 58, quien subió un recibo lo borra siempre y «Descargar mis datos» es un ZIP con foto, recibos, informes y grupos dejados: base y web el 27/12 con el OK de Sergio (`docs/OPERACION.md` §8). Falta probarlo en producción con un recibo real. Tercer bloque.
- Rama `nueva-marca` (27/12), **sin publicar**: logo nuevo y azules en toda la app, película en código, iconos y tarjeta de enlace (`DISENO.md` §0). Sin migraciones. Falta el OK de Sergio, un móvil real y volver a compilar Android, que aún lleva el icono anterior.
- PR 59, denunciar con y sin cuenta, retirar contenido, bloquear cuentas y el aviso a quien aparece sin cuenta: base y web el 27/12 con el OK de Sergio, abierto el mismo día con un correo de prueba y recorrido entero en producción. Faltan el correo definitivo y quien lo lea cada día (`docs/OPERACION.md` §9). Cuarto bloque. El quinto, textos finales, espera al abogado.
- PR 67, publicado el 28/12: reglas automáticas sobre la base, avisos de cobro que rechazan compras de prueba y claves vacías, fuera las promesas de banco y de pago que aún no existen y «Movimientos» oculta hasta que haya banco. Sin migraciones.
- Rama `errores-app` (28/12), **sin publicar**: la pantalla de error avisa al servidor. Migración `20261228150000` sin aplicar: va antes de fusionar.
- PR 78 (29/12): «Movimientos» con datos de ejemplo que no llegan a ningún grupo, y se entra por un botón en Actividad, sin pestaña propia. Sin migraciones. Publicado el 29/12; rama `movimientos-pildora`, su segunda versión: como «Añadir gasto», abajo y casi transparente. Los PR 55 y 76 tocan los mismos archivos. Falta un móvil real.
- Rama `grupos-plantillas` (29/12), **sin publicar**, contra `menu-y-plantillas`: plantilla propia para cada tipo de grupo. Sin migraciones. Aprobada por Sergio (29/12, 21:37) y unida allí con el PR 91. Falta un móvil real.
- PR 48 (prueba de medianoche) y 49 (carga más ligera): publicados el 24/12.
- Infraestructura contrastada para 1.000 usuarios (27/12, `docs/INFRAESTRUCTURA.md`): la arquitectura vale y no hace falta servidor propio. Faltan vigilancia externa, copias automáticas y una restauración de verdad. Rama `infra-mil-usuarios`, sin publicar: los recibos nuevos dejan de guardarse una hora en el navegador.
- PR 66, hábito: añadir desde el inicio, concepto opcional, salidas en las pantallas vacías, reparto de la última vez, «Vuestro año», dos avisos y grupos vivos. Base (`20261228130000_avisos_y_grupos_vivos`) y web el 28/12 con el OK de Sergio. Falta probarlo con sesión iniciada en producción y en un móvil real. Los dos avisos no llegan a nadie hasta desplegar la `bandeja` (`docs/OPERACION.md` §3), que necesita el `EXPO_ACCESS_TOKEN` de Sergio.
- PR 80 (29/12), publicado: «Tus grupos» sin total y con el saldo en el logo. PR 81, publicado: sus colores, en pastel. PR 83, publicado: «Editar» con papelera, solo para ti, y menú fijo en toda la app. Rama `grupos-limpio`: «Tus grupos» solo con los grupos; los archivados, en Perfil. Rama `ajustes-y-yo`: Perfil se llama «Yo» y sus apartados pasan a «Ajustes». Rama `icono-actividad`: dos flechas en el icono de Actividad. Sin migraciones. Falta un móvil real.
- PR 88 (29/12), publicado: candado abierto con los importes a la vista y cerrado con ellos ocultos. Sin migraciones.
- Rama `menu-y-plantillas` (29/12), **sin publicar**, PR 89: base de la app completa. Menú Grupos, Calendario, «+», Actividad y Yo; portada por tipo de grupo, gastos con su estado, calendario de recibos de todos los grupos, metas y «Mi dinero» dentro de Yo. Migraciones `20261229193715_tipo_evento` y `20261229193742_metas` aplicadas el 29/12 (OK de Sergio en tarjeta). Las fases 2 a 5 salen de aquí, cada una en su hilo. Falta un móvil real.
- Rama `mas-y-movimientos` (29/12), sobre `menu-y-plantillas`, **sin publicar**: «Movimientos» se abre desde «+» y reparte con lo acordado en el grupo. Con datos de ejemplo; banco real sin proveedor. Sin migraciones. Falta un móvil real.
- Rama `calendario` (29/12), **sin publicar**, sobre `menu-y-plantillas`: calendario de todos los grupos con semana, mes y año, filtros por grupo y tipo, y enlace en cada fecha. Sin migraciones. Lo personal de Yo entra como un filtro más: usa la migración `20261229201944` de `finanzas-personales`, ya aplicada, que esta rama incluye. Falta un móvil real.
- Rama `finanzas-personales` (29/12), **sin publicar**, sale de `menu-y-plantillas`: finanzas personales dentro de Yo (`/finanzas`), en lugar de «Mi dinero». Migración `20261229201944_finanzas_personales` aplicada el 29/12 (Sergio, tarjeta de la base real) y comparada con la probada: idéntica. Falta el visto bueno de Sergio, un móvil real, y que la política de privacidad las nombre.
- Rama `menu-y-plantillas` (29/12), **sin publicar**, PR 89: base de la app completa. Menú Grupos, Calendario, «+», Actividad y Yo; portada por tipo de grupo, gastos con su estado, calendario de recibos de todos los grupos, metas y «Mi dinero» dentro de Yo. Migraciones `20261229193715_tipo_evento` y `20261229193742_metas` aplicadas el 29/12 (OK de Sergio en tarjeta). Las fases 2 a 5 salen de aquí, cada una en su hilo. Falta un móvil real. **Fase 1 (menú) aprobada por Sergio** el 29/12 a las 21:57, para la vista móvil. Las fases 2 a 5 están aprobadas y unidas aquí (PR 91, 92, 90 y 93). Publicar pide su OK final y la etiqueta `control-aprobado` en el PR 89.
- Rama `calendario` (29/12), **sin publicar**, sobre `menu-y-plantillas`: calendario de todos los grupos con semana, mes y año, filtros por grupo y tipo, y enlace en cada fecha. Sin migraciones. Lo personal de Yo entra como un filtro más: usa la migración `20261229201944` de `finanzas-personales`, ya aplicada, que esta rama incluye. Falta un móvil real. Aprobada por Sergio (29/12, 21:49) y unida con el PR 92.
- Rama `finanzas-personales` (29/12), **sin publicar**, sale de `menu-y-plantillas`: finanzas personales dentro de Yo (`/finanzas`), en lugar de «Mi dinero». Migración `20261229201944_finanzas_personales` aplicada el 29/12 (Sergio, tarjeta de la base real) y comparada con la probada: idéntica. Aprobada por Sergio (29/12, 21:37) y unida con el PR 93. Falta un móvil real.
- Rama `mas-y-movimientos` (29/12), sobre `menu-y-plantillas`, **sin publicar**: «Movimientos» se abre desde «+» y reparte con lo acordado en el grupo. Con datos de ejemplo; banco real sin proveedor. Sin migraciones. Falta un móvil real. Aprobada por Sergio (29/12, 21:42) y unida con el PR 90.
- Rama `revision-final` (29/12), **sin publicar**, sobre `menu-y-plantillas`: fase 6, revisión de diseño, textos y funciones. Sin migraciones. Falta el visto bueno de Sergio, un móvil real y un lector de pantalla. Fuera de la app siguen pendientes: desplegar `bandeja` (sin ella no hay avisos ni se borran los archivos de los tiques), activar en Supabase la protección de contraseñas filtradas, correo de atención, textos legales definitivos y proveedor de banco.
- **Antes de datos reales de familias:** copias de producción, prueba de penetración y evaluación de impacto.
- Vercel sigue en el plan gratuito (Sergio, 27/12): rama `vercel-gratuito`, sin publicar. Vale para probar, no para abrir como negocio (`docs/VERCEL.md`).
- Primera compilación de Android (`preview`, 0.1.0) terminada el 27/12: [APK en Expo](https://expo.dev/accounts/easycountss-team/projects/easycounts/builds/1406196f-36ec-4262-ac64-2a0eca3e5e72). **Sin instalar ni probar en ningún móvil.** Es anterior a la marca nueva (PR 64): lleva el logo viejo.

## Fallos

Encontrados y reproducidos el 23/12 en local con datos inventados. Arreglados y publicados con el PR 33. Los móviles con la app anterior siguen sin enviar la versión que vieron.

| Gravedad | Fallo                                                      | Prueba que lo vigila                                     |
| -------- | ---------------------------------------------------------- | -------------------------------------------------------- |
| Bloquea  | Se podía aceptar un gasto que cambió después de verlo      | `aceptacion_version_test.sql`, recorrido de dos personas |
| Bloquea  | Una preaprobación servía para dos gastos a la vez          | `aceptacion_concurrencia_test.sh`                        |
| Importa  | Doble toque simultáneo: error técnico, sin duplicar        | `aceptacion_concurrencia_test.sh`                        |
| Importa  | El aviso de error al aceptar quedaba detrás de los botones | Recorrido de dos personas, por posición en pantalla      |
| Importa  | Sin red, «Algo ha fallado» en vez de hablar de la conexión | — (usa `isNetworkError`, ya probada)                     |

Arreglados y publicados con el PR 40 (23/12):

| Gravedad | Fallo                                                                                                         | Prueba que lo vigila              |
| -------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Bloquea  | Con más de 200 gastos, el CSV, el PDF, las estadísticas y el desglose del saldo salían incompletos sin avisar | `readAll.test.ts`, `dinero.cjs`   |
| Bloquea  | Importar: una devolución entraba como gasto, 100 USD como 100 €, el 70/30 como 50/50 y dos pagadores como uno | `importCsv.test.ts`, `dinero.cjs` |
| Importa  | Se quitaba del grupo a quien debe dinero con un toque y sin decirlo; al liquidar después salía «?»            | `dinero.cjs`                      |

**Abiertos**, encontrados al revisar el arreglo (ya estaban antes):

- Decide Sergio: un gasto preaprobado se puede editar después (otro concepto, otro reparto, hasta el importe máximo) y sigue aceptado sin volver a preguntar.
- ~~Quitar la preaprobación al editar un gasto la dejaba gastada~~ y ~~el error al cargar un grupo no ofrecía «Reintentar»~~: arreglados en el PR 38, con la migración `20261223182655` aplicada el 23/12 (OK de Sergio). Falta verlos en un móvil real.
- Decide Sergio: un gasto antiguo en que participa alguien que ya salió no se puede editar. Permitirlo cambiaría lo que debe una persona que ya no puede aceptarlo ni verlo.
- ~~Quien administra puede activar solo la aceptación automática~~: arreglado en el PR 56, publicado el 27/12.

## Ruta a enero

| #   | Qué                                                                | Terminado cuando                                                                                              | Fecha     | Quién                                             |
| --- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------- |
| 1   | Checks de dinero, privacidad, invitación, aprobación y liquidación | Los tres fallos de arriba con prueba en CI y migración aplicada                                               | 27/12     | Claude; Sergio da el OK a la migración            |
| 2   | Compilación Android instalable                                     | APK `preview` abierto en un móvil real                                                                        | **28/12** | Sergio (instalar el APK, ya compilado, y abrirlo) |
| 3   | Segunda persona sin ayuda en menos de 2 min                        | Rondas 1 y 2 de `docs/PRUEBA_DOS_PERSONAS.md`; cierre con 5 parejas                                           | 04/01     | Sergio y Jorge                                    |
| 4   | Cuenta de Google Play, 12 personas de prueba (mejor 15) y AAB      | Las 12 dentro el mismo 05/01. El AAB sale del perfil `production`: hace falta el OK de Sergio antes del 03/01 | **05/01** | Sergio y Jorge                                    |
| 5   | Legal y privacidad                                                 | Textos de `docs/LEGAL_BORRADORES.md` revisados por un profesional                                             | 12/01     | Jorge                                             |
| 6   | Cuenta de Apple (gasto) y TestFlight                               | Compilación en un iPhone                                                                                      | 08/01     | Sergio                                            |
| 7   | Beta con 20–50 personas y una exportación real de Tricount         | Lista cerrada y el archivo probado                                                                            | 15/01     | Sergio y Jorge                                    |
| 8   | Congelar funciones                                                 | Solo correcciones                                                                                             | 25/01     | Todos                                             |
| 9   | Publicar                                                           | Puertas legal, privacidad, pagos y dos personas en verde y OK de Sergio                                       | 30/01     | Sergio                                            |

**El margen de Google Play es de unos 4 días.** Una cuenta personal nueva necesita 12 personas dentro de la prueba cerrada 14 días seguidos antes de pedir producción, y esa revisión suele tardar hasta 7 días: 05/01 → 19/01 → 26/01. Si la persona número 12 entra el 9, el 30 ya no llega.

## Bloqueos

| Qué                                                                                                                                                                         | Quién          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| Proyecto de Firebase para los avisos en Android                                                                                                                             | Sergio         |
| Tipo de cuenta de Google Play: personal u organización (riesgo 3 de `docs/AUDITORIA.md`)                                                                                    | Sergio y Jorge |
| Apple Developer, 99 $/año                                                                                                                                                   | Sergio         |
| Entrar con Google y Apple, CAPTCHA, contraseñas filtradas, correos en castellano (`docs/ACTIVAR.md`)                                                                        | Sergio         |
| Sandbox local (`docs/AUDITORIA.md`, «Solo Sergio»)                                                                                                                          | Sergio         |
| Elegir el verde; señalar el vídeo de referencia de la intro                                                                                                                 | Sergio         |
| Revisión legal (borradores, y textos de `/verificar`, informe y seguridad), precios del pase y, si se cobra, cuentas de cobro (tiendas, RevenueCat, Stripe) antes del 11/01 | Jorge          |
| **Nombre sin comprobar en OEPM y EUIPO**, y hay apps llamadas «EasyCount». Antes de crear las fichas                                                                        | Sergio y Jorge |
| Presupuestos de agregadores bancarios (`docs/BANCO_AGREGADORES.md`), para después del lanzamiento                                                                           | Jorge          |

## Pendiente de código, después de la ruta

Viaje del círculo y tarjeta para compartir en nativo · errores del servidor en inglés · avisos de fallos en producción (hoy no hay ninguno; conviene antes de la prueba cerrada) · 29 avisos de `npm audit`, ninguno en la web publicada (`DECISIONS.md`) · 8 parches de Expo SDK 58 · banco real · widgets.

## Pendiente de probar en un móvil real

En cuanto haya APK: alta completa y película (con un defecto hacia el segundo 14,9), punto de millar en Hermes, vibración, gesto del círculo, 60 fps, lector de pantalla, icono y arranque nativos. Lista completa en `QA.md`.

## Siguiente paso

Fila 1: hecha y publicada con el PR 33. La migración `20261223105616_aceptar_lo_visto` está aplicada en Supabase desde el 23/12 a las 11:56 (OK de Sergio). Lo siguiente es la fila 2: instalar el APK en un móvil y pasar la lista de `docs/MOVIL.md`.
