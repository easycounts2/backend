# Diseño y movimiento de easycounts

Fuente de verdad del sistema visual y de movimiento. Lo que aquí se nombra existe en el código:
tokens en `src/theme/tokens.ts`, símbolo en `src/components/brand/`, vibración en `src/lib/haptics.ts`.

**Vigente desde el 27/12/2026: §0.** Donde los apartados siguientes hablan de círculo partido, mitades, pino, menta, alba,
tiza o metraje, cuentan cómo se llegó hasta aquí: la forma y el color ya son los de §0. Siguen valiendo las reglas de
movimiento, vibración, texto y comprobación.

## 0. Marca nueva (27/12/2026)

La forma sale del logo definitivo del Drive (Kit de marca > Propuestas def): un anillo abierto, la «C», con dos barras
iguales dentro, el «=». El color lo pidió Sergio el 27/12: azules, no verdes. Los valores exactos son propuesta de Claude.

### 0.1 Color y letra

| Nombre | Valor | Dónde |
| --- | --- | --- |
| Noche | `#113A78` | Anillo, acciones, icono, película |
| Azul | `#0D6AD7` | Barras: lo que ya cuenta |
| Cielo | `#97C9FD` | Lo que espera. En oscuro, las barras y las acciones |
| Bruma | `#DCE9FA` | Superficies tranquilas |
| Tinta | `#111B2E` | Texto |
| Papel | `#F6F9FD` | Fondo |

Un solo tono, sin degradados ni segundo acento. Rojo solo para errores. Letra: Onest, la misma del nombre en el logo, que va
trazado y no escrito (`wordmarkPath.ts`). `contrast.test.ts` vigila AA en claro y oscuro y que la gama siga siendo azul.

### 0.2 El símbolo es la interfaz

| Pieza | Qué dice |
| --- | --- |
| Anillo | El total o el grupo |
| Barra de arriba | Lo tuyo, lo que ya está hecho |
| Barra de abajo | Lo de los demás, lo que toca ahora |
| Largo de las barras | El importe: la mayor va entera y la otra guarda la proporción exacta (`barLengths`) |
| Iguales, a ras y del mismo azul: «=» | Al día. Solo si es verdad |
| La de abajo fuera y en cielo | Algo espera una decisión |
| La de arriba corrida hacia dentro | Falta liquidar |
| La de abajo guardada, con su contorno | Modo discreto. Los largos se igualan para no delatar importes |
| Gris | Ya no cuenta |

- `Mark` lleva las proporciones del logo (listas, iconos). `LivingMark`, las mismas piezas con barras altas para escribir dentro.
- El texto se adapta a la barra (`BarFace`): si no cabe dentro, sale a su lado. Una barra más corta que su alto acaba en punto.
- Gesto: llevar la barra de abajo a ras de la otra **abre** el paso siguiente. Nunca acepta ni paga. La pista va debajo.
- Repartir: un asa entre las dos barras (`SplitDial`), con imán en partes iguales. También con teclado y lector de pantalla.
- Saldos: `BalanceBars`, una barra por persona a los dos lados de un eje. Los dos lados suman siempre lo mismo.
- Viaje entre pantallas: el símbolo de la fila crece hasta ser el del grupo; las proporciones del logo se funden en las de la app.

### 0.3 Película

Ya no hay vídeo: se dibuja en código con el mismo símbolo, en unos 14 s y sin sonido. Saluda por el nombre, la noche sale del
anillo, cuatro ideas (cada una, un gesto de las barras), logo con el lema y vuelo hasta «Tu primer grupo». Con movimiento
reducido son las mismas escenas quietas, a ritmo de «Siguiente». La app pesa menos: se van tres vídeos y `expo-video`.

### 0.4 Rutas valoradas

| Ruta | Juicio |
| --- | --- |
| Cambiar solo colores y logo, y dejar el círculo partido dentro | Descartada: dos marcas en una app |
| Importes dentro de las barras y el anillo como total | **Elegida**: el «=» dice «al día» sin explicarlo |
| El anillo como gráfico de sectores | Descartada: rompe el logo, que siempre abre a la derecha |

### 0.5 Imágenes

`node scripts/marca/generar.cjs [carpeta]` saca del código el icono, las portadas de arranque, los de la web, la tarjeta de
enlace y, si se le da una carpeta, el kit suelto en SVG y PNG. No se retocan a mano.

### 0.6 Autoevaluación

Claude, sobre capturas; no es una aprobación. Grupo 9,3 · Grupos 9 · Gasto 9 · Repartir 9,1 · Liquidar 9 · Saldos 9 · Bienvenida
9 · Invitación 9 · Película 9,2 · Estadísticas 8,8 (la barra pequeña queda en un punto; se entiende por la cifra) · Movimientos
8,7 (lista correcta, sin momento propio). Falta verlo en un móvil real.

## 1. Auditoría visual de partida (sin tocar código)

En [docs/historial/DISENO.md](docs/historial/DISENO.md) §1: cómo estaba antes del 22/12.

## 2. Proceso creativo

En [docs/historial/DISENO.md](docs/historial/DISENO.md) §2: rutas estudiadas.

## 3. Tokens

### Movimiento (`motion`, `curves`, `climaxSpring`, `circle`)

| Token            | Valor                     | Para qué                                                   |
| ---------------- | ------------------------- | ---------------------------------------------------------- |
| `motion.fast`    | 150 ms                    | Pulsar, cambiar color                                      |
| `motion.base`    | 240 ms                    | Aparecer, desaparecer, cifras del cuentakilómetros         |
| `motion.slow`    | 420 ms                    | Corte del círculo al cambiar el reparto, contadores        |
| `motion.climax`  | 900 ms                    | Solo liquidar. Único caso por encima de 450 ms             |
| `motion.reduced` | 150 ms                    | Fundido que sustituye a todo con «reducir movimiento»      |
| `curves.reparto` | (0.2, 0.8, 0.2, 1)        | Cambios de importe: responde ya, se posa                   |
| `curves.encaje`  | (0.34, 1.36, 0.64, 1)     | Algo queda decidido: un rebase pequeño y quieto            |
| `curves.velo`    | (0.65, 0, 0.35, 1)        | Ocultar y desvelar                                         |
| `curves.salida`  | (0.4, 0, 1, 1)            | Lo que se va                                               |
| `climaxSpring`   | damping 16, stiffness 140 | Las mitades encajan al liquidar sin oscilar más de una vez |
| `circle.gap`     | 0,10 del diámetro         | La línea del logo (4/40)                                   |
| `circle.apart`   | 0,18                      | Separación máxima con pendientes                           |
| `circle.shift`   | 0,12                      | Desalineado máximo si falta liquidar                       |

### Vibración (`haptic`)

`paso` (seleccionar), `sello` (aceptar), `aldia` (liquidar). En web no hace nada y nunca bloquea una acción.

### Color, letra y forma: el kit de marca del Drive manda

Fuente: Drive compartido, Marketing > Kit de marca EasyCounts (`easycounts-tokens.json` y la guía). Los valores de `tokens.ts` son los del kit, claro y oscuro.

| Token                             | Qué es                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `fields`                          | Campos de color enteros, como las piezas de campaña: `tiza`, `menta`, `pino`, `alba` y `velo` (neutro) |
| `type.hero` / `display` / `title` | Onest SemiBold 56 / 40 / 32 con interletraje −4 % / −4 % / −2,5 %                                      |
| `type.label`                      | 12 px, SemiBold, mayúsculas, +16 %                                                                     |
| `radius`                          | 10 campos, 20 tarjetas, 28 paneles de color, píldora en botones                                        |
| `touchShadow`                     | La única sombra; solo en lo que se toca                                                                |
| `BrandIcon`                       | Los diez iconos del kit, trazo de 1,6 px                                                               |

**El color cuenta el estado**: desde el rediseño (§8.3) ya no lo hace un panel de color sino el propio círculo. Con importes ocultos la mitad de abajo se guarda, para no delatar el estado. Sin gastos no se celebra nada.

**Rojo**: solo errores y acciones destructivas. Ni deudas ni presupuestos superados.

Lema único, decidido el 22/12: «Tus cuentas, claras. Sin discutir.».

Diferencias a propósito con el kit: titulares de pantalla a 32 px en vez de 34 e interlineado de 24 en vez de 26, para que quepa más en el móvil.

#### Rutas valoradas para llevar el kit a la app

Puntos de 1 a 5 en originalidad, claridad en 5 s, emoción, memorabilidad, simplicidad y potencial de compartirse.

| Ruta                                                  | O   | C   | E   | M   | S   | P   | Total  |
| ----------------------------------------------------- | --- | --- | --- | --- | --- | --- | ------ |
| A. El saldo es un cartel y su color es el estado      | 5   | 5   | 4   | 5   | 4   | 5   | **28** |
| B. Bienvenida como tres historias a pantalla completa | 3   | 5   | 4   | 4   | 5   | 5   | **26** |
| C. El color sale del círculo y llena la superficie    | 5   | 4   | 5   | 5   | 4   | 4   | **27** |
| D. Solo ajustar valores (colores, letra, radios)      | 1   | 3   | 1   | 1   | 5   | 1   | 12     |
| E. Medias lunas gigantes de fondo en cada pantalla    | 3   | 2   | 3   | 3   | 2   | 4   | 17     |

Se combinan A, B y C sobre la base de D. E se descarta: decora sin contar nada. En la ronda de simplificar se quitaron la segunda animación de la demo al pagar, la etiqueta que repetía «al día» y el texto de bienvenida que repetía la rueda.

## 4. El círculo partido como sistema

En [docs/historial/DISENO.md](docs/historial/DISENO.md) §4: cálculo del área y la separación; la forma vigente es la de §0.

## 5. Catálogo de transiciones

| Nombre                   | Qué cuenta                                       | Implementación                                                                                        | Duración | Interrupción                           | Reducir movimiento       |
| ------------------------ | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | -------- | -------------------------------------- | ------------------------ |
| Viaje entre pantallas    | De dónde viene lo que abres                      | `flight.tsx`: una copia vuela de la fila al círculo grande y vuelve; `flightSpring`                   | ~600 ms  | Se puede salir a mitad                 | Fundido, sin viaje       |
| Repartir con el dedo     | La línea es el reparto                           | `SplitDial`: el corte sigue al dedo; imán en partes iguales, mitad y acordado                         | Directa  | Manda el dedo                          | Igual, sin muelle        |
| Reparto vivo             | El corte se mueve al cambiar importes o personas | `SplitCircle` `fraction`, `curves.reparto`                                                            | 420 ms   | Retoma desde donde esté (shared value) | Salta                    |
| Separación por pendiente | Hay algo por aceptar                             | `apart`, `curves.encaje`                                                                              | 240 ms   | Igual                                  | Salta                    |
| Sello                    | Aceptado                                         | `LivingCircle` se cierra con `closes="sello"` + `haptic('sello')`                                     | 240 ms   | Retoma                                 | Cerrado sin recorrido    |
| Cuentakilómetros         | Un importe cambia                                | `Odometer`: cada cifra es una columna 0–9 que se desplaza; de derecha a izquierda, 30 ms entre cifras | ≤ 420 ms | Retoma                                 | Cambia sin rodar         |
| Clímax «al día»          | Deuda saldada                                    | `LivingCircle` `open={0}`: muelle `climaxSpring` + `haptic('aldia')`                                  | ≤ 900 ms | El muelle retoma                       | Estado final y vibración |
| Pago parcial             | Se acercan, no cierran                           | `PayCircle stage="partial"`                                                                           | 240 ms   | Retoma                                 | Salta                    |
| Velo                     | Ocultar importes                                 | `useDiscreet` + `useMoney`: importes a «•••,•• €» y el círculo se cierra                              | 240 ms   | Inmediata                              | Igual                    |
| Respiro                  | Vacío o carga                                    | `AnimatedLogo` sobre `SplitCircle`                                                                    | 240 ms   | Se cancela al desmontar                | Quieto                   |
| Interruptor              | Física suave                                     | `BrandSwitch`: muelle corto + `haptic('paso')`                                                        | ~250 ms  | Retoma                                 | Salta                    |
| Pulsar                   | Respuesta táctil                                 | `pressScale` 0,97 (ya existente)                                                                      | 150 ms   | —                                      | Sin escala               |
| Entrada de listas        | Orden de lectura                                 | `MotionItem` (ya existente)                                                                           | 240 ms   | —                                      | Sin desplazamiento       |

Retirados en el rediseño del 22/12 porque competían con el círculo: apertura con retícula, rueda de palabras, campo de
color, pliegue y tarjeta final 3D.

Pendientes del catálogo pedido, con motivo:

- **Elemento compartido entre pantallas:** hecho en web (ver §10). En las apps nativas falta.
- **Tarjetas que se parten** y **gráficos que se transforman**: se probaron en papel y se descartaron por ahora (ver §6); las estadísticas ya animan sus barras con `BarFill`.

## 6. Descartado y por qué

En [docs/historial/DISENO.md](docs/historial/DISENO.md) §6: lo descartado; léelo antes de proponer una idea nueva de movimiento.

## 7. Pruebas del criterio de salida

En [docs/historial/DISENO.md](docs/historial/DISENO.md) §7: pruebas del 22/12.

## 8. Rediseño de la experiencia (22/12)

En [docs/historial/DISENO.md](docs/historial/DISENO.md) §8: rediseño del 22/12: gesto, textos, vibración y casos extremos; léelo si tocas el gesto.

## Añadido el 22/12

- **Transición del círculo (retirada al integrar el rediseño, 22/12):** el fundido en círculo desde el dedo competía con el círculo vivo de la fila y del grupo. Queda el elemento compartido de arriba como pendiente.
- **Tarjeta para compartir** (`src/features/stats/ShareCard.tsx`): cuadrada, 1080 × 1080, Tiza con el círculo partido, recuento en Pino y marca. Sin importes, nombres ni conceptos. Captura: `capturas/diseno/tarjeta-compartir.png`.

## 9. Película de introducción (22/12)

En [docs/historial/DISENO.md](docs/historial/DISENO.md) §9: película: léelo si tocas `src/features/film`.

## 10. Nivel premium (22/12/2026)

Objetivo: que cada pantalla nazca de la anterior y que las tres acciones del día (mirar, decidir, apuntar) se hagan sobre
el mismo círculo. Los cinco vídeos de referencia dieron principios (un objeto que no se corta entre planos, respuesta
pegada al dedo, vacío alrededor de lo importante), no estética.

![Antes, arriba; después, abajo](docs/diseno/premium-antes-despues.jpg)
![El viaje, fotograma a fotograma](docs/diseno/premium-viaje.jpg)
![Escritorio: antes, arriba; después, abajo](docs/diseno/premium-escritorio.jpg)
![Oscuro](docs/diseno/premium-oscuro.jpg)

### 10.1 Qué cambia y por qué

| Pantalla       | Qué fallaba                                          | Qué hace ahora                                                                 |
| -------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------ |
| Todas          | Corte seco al navegar                                | El círculo tocado viaja, crece y vuelve a su fila; el titular pasa a la barra  |
| Grupos         | Los permisos ocupaban la portada; sin visión de todo | Cuánto está a tu favor y cuánto te toca poner; permisos al final               |
| Grupo          | Lista plana                                          | «Te toca decidir» primero; el resto, por meses                                 |
| Aprobar        | Callejón tras aceptar                                | «Siguiente: Cena de vecinos», y al acabar «Volver al grupo»                    |
| Nuevo gasto    | El reparto desigual era un formulario                | Se arrastra la línea del círculo; los importes suman siempre el total          |
| Registrar pago | Terminaba en «Atrás»                                 | Termina en «Listo»                                                             |
| Invitar        | El QR quedaba debajo de una tarjeta                  | El QR es el protagonista, con el círculo en el centro                          |
| Barra          | Iconos quietos                                       | Grupos es el círculo; Actividad lleva un punto melocotón solo si hay algo tuyo |
| Carga          | Tarjetas grises                                      | La silueta de la pantalla que viene, sin parón en la primera navegación        |

Sin cambios de estructura, a propósito: bienvenida, acceso, saldos, estadísticas, informe, reglas y baja de cuenta ya
contestaban su pregunta. Solo heredan titular, carga y transición.

### 10.2 Reglas del viaje

- Viaja el objeto tocado y solo él; lo demás funde. El texto del círculo aparece al posarse.
- Sale de la medida real en pantalla. Si el destino no aparece en 1,5 s (0,2 s a la vuelta), no hay viaje y no se nota.
- Nunca bloquea: la pantalla nueva se puede tocar y leer mientras vuela.
- Con movimiento reducido no vuela: funde.

### 10.3 Autoevaluación

Notas de quien lo ha hecho, sobre capturas y grabaciones. **No son de usuarios.** Movimiento no pasa de 9 mientras no se
pruebe en un móvil real, así que ninguna pantalla se da por 10 en todo.

| Pantalla       | Deseo   | Firma  | Jerarquía | Tipografía y espaciado | Color | Movimiento (web) | Claridad | Contención |
| -------------- | ------- | ------ | --------- | ---------------------- | ----- | ---------------- | -------- | ---------- |
| Grupos         | 9 → 9,5 | 10     | 9 → 10    | 9                      | 9     | 9                | 9 → 10   | 9          |
| Grupo          | 10      | 10     | 10        | 9                      | 10    | 9                | 9 → 10   | 9          |
| Aprobar        | 9 → 10  | 10     | 10        | 9                      | 9     | 9                | 10       | 9          |
| Nuevo gasto    | 9 → 10  | 10     | 9 → 9,5   | 9                      | 9     | 9                | 9        | 9          |
| Registrar pago | 9       | 10     | 9         | 9                      | 9     | 9                | 10       | 9          |
| Invitar        | 9       | 9 → 10 | 9 → 10    | 9                      | 9     | 9                | 9        | 9          |

Lo que impide el 10: en Nuevo gasto conviven tres maneras de repartir (dial, chips y «Pagaron varios»); y en un procesador cuatro veces más lento el viaje espera unos 350 ms antes de salir.

## 11. La segunda persona (22/12/2026) · SIN CERRAR

Objetivo: invitación aceptada y grupo activo en menos de 2 minutos, sin ayuda. Falta la prueba con personas reales
([docs/PRUEBA_DOS_PERSONAS.md](docs/PRUEBA_DOS_PERSONAS.md)); hasta entonces no hay puntuación definitiva.

**La idea:** la mitad de arriba es quien invita y la de abajo eres tú. Al escribir tu nombre aparece en tu mitad y se
acerca; al entrar, el círculo se cierra. Quien invita ve cerrarse el mismo círculo en su móvil, a la vez.

| Paso                  | Antes                                                               | Ahora                                           |
| --------------------- | ------------------------------------------------------------------- | ----------------------------------------------- |
| Entrar sin cuenta     | Dos pantallas; el segundo botón se quedaba bloqueado hasta recargar | Una pantalla, un campo y un botón               |
| Nombre en el grupo    | «Invitado»                                                          | El suyo                                         |
| Permisos              | Otra pantalla después de entrar                                     | Una línea junto al botón, como en el registro   |
| Con aprobación        | «Comprobar ahora» y «Abrir el grupo»                                | Entra sola en unos 3 segundos                   |
| Quien invita          | Salir de la pantalla del código para ver la petición                | La petición y «Marta ya está dentro» salen allí |
| Dentro, sin cuenta    | «Añadir gasto», que el servidor rechazaba al guardar                | «Crear cuenta para apuntar gastos»              |
| Mientras carga la app | Pantalla en blanco (8,7 s con 4G lenta)                             | El círculo, en 0,2–0,3 s                        |

Tiempos con pausas de persona **simuladas** (3,5 s por pantalla, 1,2 s por toque, 0,28 s por letra). Son una estimación:

| Caso           | Antes                                    | Ahora                        |
| -------------- | ---------------------------------------- | ---------------------------- |
| Enlace directo | 16,6 s, 3 toques, 3 pantallas y recargar | 9,2 s, 2 toques, 1 pantalla  |
| Con aprobación | 34,9 s, 6 toques, 5 pantallas y recargar | 17,9 s, 2 toques, 1 pantalla |

**Medido en píxeles** (`scripts/plato/medidas.cjs`, Chrome a 390 × 844 y densidad 3):

- Círculo: el área de cada mitad se separa como mucho 0,13 puntos del reparto que se lee (33,46 % frente a 33,33 %).
  Centrado, 0,00 px de error en las cuatro pantallas medidas.
- Paleta: entre el 98,5 % y el 99,1 % de los píxeles de diez pantallas son exactamente un color de los tokens. El resto
  son bordes suavizados; ningún color de fuera llega al 0,1 % de una pantalla.
- Verde, **sin decidir**: la app usa el del kit (#1F5442); las instrucciones piden #173B33 y #1D4A3E. Los tres pasan AA.

| Verde               | Sobre el fondo | Blanco encima | Frente al melocotón |
| ------------------- | -------------- | ------------- | ------------------- |
| #1F5442 (en la app) | 8,3:1          | 8,7:1         | 4,2:1               |
| #1D4A3E             | 9,3:1          | 10,0:1        | 5,5:1               |
| #173B33             | 11,4:1         | 12,3:1        | 6,1:1               |

## 12. Comprobar un informe y seguridad (23/12/2026)

- **Verificador:** arriba lo que traes, abajo lo que consta. Las mitades solo encajan si son lo mismo; si no consta, la de abajo queda en contorno. El resultado es el titular y sube a la vista solo.
- **Salida rápida:** una barra en su propio hueco, no flotando: no tapa importes ni botones. Sin rojo ni icono de alarma.
- **La pregunta de seguridad** va antes de invitar y con dos botones del mismo peso: ninguna respuesta es la «buena».
- **Una sola parte** se dice en texto apagado bajo el círculo, sin color de error: es un hecho, no un fallo.

Puntuación propia, sin personas ajenas: verificador 9, seguridad 9, informe 8. El informe es una lista larga de botones y **no llega al 9**: se rehace cuando el despacho diga qué necesita leer.

## 13. Borde superior (23/12/2026)

La franja de la hora es parte de la pantalla: mismo color que lo que tiene debajo, lisa, sin difuminado. Quien cambie el color de arriba a pantalla completa lo declara con `useTopEdge` (hoy: tema, película y salida rápida). Ningún elemento fijo estrecho puede quedar centrado en los primeros píxeles.

## 14. Un gasto que se repite (24/12/2026)

- **El rastro de fechas** (`RepeatChoice`): el gasto y sus tres próximas fechas, cada una con el mismo corte que el círculo grande. Las siguientes salen de la primera, más pequeñas y abiertas porque aún no han llegado. Con «reducir movimiento», fundido en su sitio. El círculo grande sigue siendo el protagonista.
- **El botón dice lo que hace:** «Guardar y repetir cada mes», no un «Guardar» igual para todo.
- El interruptor va a la vista, pegado al reparto, no dentro de «Fecha, categoría y más».
- Con los importes ocultos, el rastro enseña el corte del logo, no el reparto.

## 15. La edad (27/12/2026)

`AgeCheck`: casilla, y al intentarlo sin marcar, borde rojo y una frase que dice por qué. En el registro cuenta como cuarto paso del círculo: se cierra al marcarla. En la invitación va en la barra fija, pegada al botón. Sin fecha de nacimiento, sin pantalla aparte y sin tono de reproche.

## 16. Contar sin preguntar (27/12/2026)

`grupos/[id]/acuerdo`: el círculo partido es el acuerdo. Las mitades se separan según cuántas personas faltan y se juntan con el sí de todas; debajo, «Falta 1 de 2». Después, qué contaría y quién ha dicho que sí. Los dos botones van fijos y juntos: aceptar, o «Prefiero que se pregunte», que no riñe ni insiste. En el grupo solo sale un aviso a quien falta, y desaparece si prefiere que no.

## 17. Borrar un recibo (27/12/2026)

En el gasto, dentro de «Recibo», una fila por cada recibo que subiste tú: el que se ve y los que cambiaste. El segundo toque confirma en la misma fila, y es ahí donde se dice que queda escrito y que se puede disputar. En «Borrar tu cuenta», un interruptor bajo el texto, apagado, solo si subiste alguno.

## 18. Denunciar y aparecer sin cuenta (27/12/2026)

«Denunciar» va al final del gasto y de la ficha de cada persona, como texto y sin rojo: está cuando se busca y no acusa a nadie. Al enviarla, las mitades encajan («Denuncia» y «Recibida»), con la referencia por encima del círculo. En `/sin-cuenta` la mitad de abajo es solo un contorno: esa persona aún no ha dicho nada.

## 19. Ordenar «Tus grupos» (28/12/2026)

La fila deja el símbolo y se queda en el nombre: al ordenar no se leen saldos. La que llevas en la mano pasa a la superficie blanca (elevada en oscuro) y va pegada al dedo; las demás le hacen sitio con `flightSpring`. Con movimiento reducido saltan a su puesto. Dos flechas de tamaño táctil completo hacen lo mismo con teclado y lector de pantalla, que oye el puesto nuevo. Fila de alto fijo, letra ampliable hasta 1,4.
