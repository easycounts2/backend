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

| Nombre                       | Valor                          | Dónde                                                                           |
| ---------------------------- | ------------------------------ | ------------------------------------------------------------------------------- |
| Noche                        | `#113A78`                      | Anillo, icono, película y el panel héroe de cada grupo. No es color de botón    |
| Azul                         | `#0D6AD7`                      | El único acento: botones, enlaces, lo elegido, y las barras de lo que ya cuenta |
| Cielo                        | `#97C9FD`                      | Lo que espera. En oscuro, las barras y las acciones                             |
| Bruma                        | `#DCE9FA`                      | Superficies tranquilas                                                          |
| Tinta                        | `#111B2E`                      | Texto                                                                           |
| Papel                        | `#F6F9FD`                      | Fondo                                                                           |
| Saldo, arriba (`balanceTop`) | `#97C9FD` (cielo)              | Barra de abajo de la tarjeta en «Tus grupos», si te deben                       |
| Saldo, abajo (`balanceLow`)  | `#4A97EE`                      | Barra de arriba de la tarjeta, si te deben o si debes                           |
| Debes (`owe`)                | `#FFE08A`; en oscuro `#FBE3A0` | Barra de abajo, si debes                                                        |

Un solo tono, sin degradados ni segundo acento, salvo el amarillo pastel de «debes» (Sergio, 29/12), que nunca van solos: la barra también es la larga y la fila lo dice con palabras. Rojo solo para errores. **Serif itálica** (Newsreader, `Headline`): una sola palabra del titular, solo en la entrada (bienvenida y primer grupo). Nunca en cifras, listas ni pantallas de uso. Letra: Onest, la misma del nombre en el logo, que va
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

- En «Tus grupos» cada tarjeta lleva su propia «C» (`CardMark`), con el largo real de lo que has puesto y lo que te toca: no hay dos iguales. A cero, el «=» del logo; te deben, la larga es la de arriba, en dos azules pastel; debes, la larga es la de abajo, en amarillo pastel.
- Icono de Actividad: una campana (diseño de Sergio del 29/12, que sustituye a las dos flechas). Con aviso, un punto azul.
- **Menú fijo** (`AppBar`, Sergio 29/12): Grupos, Mi dinero, «+», Actividad y Perfil, siempre a la vista, también dentro de un grupo, un gasto o la ayuda. Abajo en móvil y tableta; a la izquierda desde 1024 px. La acción de cada pantalla (`dock`) va justo encima. Lo que antes subía como hoja sube igual, pero sin taparlo. Solo falta en la entrada (película y primer grupo), al aceptar condiciones, con la app bloqueada y en el informe de solo lectura.
- **«+»**: círculo azul que asoma 14 px sobre la línea del menú; en escritorio, arriba del lateral. Dentro de un grupo apunta ahí; fuera, en el último usado, a la vista y cambiable. Sin cuenta no está. Apuntando ya un gasto, descansa.
- **Un grupo, tres capas** (hilo 1, 30/12). Cada cosa vive en un solo sitio:
  1. **Lo diario, en pestañas iguales en todos los grupos:** Gastos · Recibos · Acuerdo. Viaje, amigos y evento no llevan Recibos. Juntas a la izquierda.
  2. **Lo demás, tras «Más»** (`grupos/[id]/mas`), píldora arriba a la derecha: personas e invitar; cerrar cuentas (saldos, pago, repaso, exportar, informe); mirar con calma (hijos, día a día, en qué se va o estadísticas, presupuesto, metas), y el grupo (importar, pase, ajustes). Filas de una línea; la segunda solo si trae un dato vivo.
  3. **Ajustes del grupo:** solo lo que se configura. No lleva a otras pantallas del grupo.
- **Portada** (pestaña Gastos; hilo 2, 30/12), de arriba abajo:
  1. **Panel noche** (`Hero`), el único foco: frase («Alex te debe», «Te toca pasarle a Bruno», «Quedáis en paz»), cifra de hasta 56 px que se ajusta al hueco y el medidor. Si hay foto de portada, va detrás con un velo azul (`heroVeil`) que mantiene el contraste AA. Sin datos leídos no se afirma nada: sale el hueco.
  2. **Medidor** (`HeroMark`): el anillo de la «C» con las dos barras saliendo por su boca hasta el borde del panel. Tocarlas abre «Por qué». Arriba «Has puesto» (gastos y pagos), abajo «Te toca». Su diferencia es siempre tu saldo (`meterOf`); al saldar miden lo mismo y toman el mismo azul: «=». Se deslizan solo con `transform`. Con importes ocultos se igualan para no delatar nada.
  3. **Saldar e Invitar**, siempre en el panel. En coparentalidad, «Registrar pago». Con varias personas, Saldar lleva a elegir a quién. Invitar solo lo ve quien puede invitar.
  4. **«Por qué»** abre ahí mismo una barra por persona, quién paga a quién y «Ver gasto a gasto».
  5. **Filas** (`Signals`): lo que espera tu decisión, en bruma, y como mucho dos propias del tipo. Una fila sin nada que decir no sale.
  6. **Gastos y pagos por meses** (`Statement`), con «Todos / Me afectan». Cada gasto dice qué le hace a tu saldo: «te suma», «te resta», «no te afecta». En «Me afectan», las sumas de los meses dan tu saldo.
- **Nuevo gasto** (`gasto/nuevo.tsx`, 30/12), de arriba abajo: importe enorme; concepto con la cámara al lado; categorías en una fila; quién pagó y para quién, con caras y «Elegir a todos / Quitar a todos»; «Ajustar reparto», cuya puerta son las dos barras de la «C» (`SplitDoor`); y «Fecha, repetir y más». Abajo, fijo: qué le hace a tu saldo, o el error, y «Guardar».
  - Lo habitual es importe y «Guardar»: hoy, pagas tú, para todos y a partes iguales.
  - Al abrir un pliegue, sube al principio de la pantalla (`useBringUp`): lo abierto nunca queda bajo la barra.
  - La cuenta del reparto se escribe entera, con el céntimo que sobra y a quién le toca.
- **Tus grupos** (`Overview`, `GroupCard`): «En total, te deben» con su cifra, por aceptar y próximo recibo; después, una tarjeta en azul pastel por grupo con tipo y personas, saldo en frase, total, último gasto, caras y una sola acción. La acción es «Revisar» si algo espera tu decisión y «Saldar» si no. Las divisas nunca se suman entre sí. Debajo, crear grupo eligiendo el tipo: dos toques y el nombre.
- **Lo tocable y lo que no** (hilo 4, 30/12). Se toca: píldora con relleno azul o borde fino, texto azul, texto subrayado y fila con flecha. No se toca: texto en tinta o gris y barras sin nada escrito (`WordBars`: dos columnas finas para lo que se cuenta con palabras). Un estado nunca va en píldora junto a un botón.
- **Una acción por pantalla:** si la pantalla tiene su botón fijo abajo, el «+» descansa en bruma (`useDock`). En «Más» las filas no llevan icono: se repetían y no distinguían nada.
- **Fotografía:** portada del grupo (`useCover`, solo en este dispositivo) en la tarjeta y tras el panel, y foto del recibo a la vista en el gasto (`ReceiptPreview`). Con importes ocultos o si es PDF, queda la fila «Ver tique».
- **Movimiento:** una animación por pantalla, las barras. En el grupo crecen hasta su medida; en la lista solo se mueven si cambia tu cuenta. Con movimiento reducido salen ya en su sitio.
- **Tokens del panel:** `hero`, `onHero`, `onHeroMuted`, `heroBar`, `onHeroBar`, `heroRing`, `heroVeil` (sobre la foto) y `tint`, con su contraste en `contrast.test.ts`.
- **Lo propio de cada tipo** está en sus filas y en «Más» (`template.ts`, que es la lista vigente); cada parte tiene su pantalla, `grupos/[id]/parte/[parte]`.

- **Yo:** nombre, tu dinero y «Ocultar importes» como interruptor. Sin símbolo: ahí las barras no medían nada.

- **Editar «Tus grupos»**: a la derecha de cada fila, dos columnas iguales de dos botones: lápiz sobre papelera y subir sobre bajar. En modo discreto, siempre el logo.
- `Mark` lleva las proporciones del logo (listas, iconos). `LivingMark`, las mismas piezas con barras altas para escribir dentro.
- El texto se adapta a la barra (`BarFace`): si no cabe dentro, sale a su lado. Una barra más corta que su alto acaba en punto.
- Gesto: llevar la barra de abajo a ras de la otra **abre** el paso siguiente. Nunca acepta ni paga. La pista va debajo.
- Repartir: un asa entre las dos barras (`SplitDial`), con imán en partes iguales. También con teclado y lector de pantalla.
- Saldos: `BalanceBars`, una barra por persona a los dos lados de un eje. Los dos lados suman siempre lo mismo.
- Viaje entre pantallas: el símbolo viaja donde lo hay en las dos (gasto y pago). De la lista a la portada del grupo ya no, porque la portada no lo lleva (29/12).

- Puerta a «Movimientos» (`MovementsDoor`, colores en `glass`): el mismo botón que «Añadir gasto» (`Button`: ancho, alto, letra) y casi transparente, en la barra de abajo de lo que abre «+». Con el gasto en blanco está ella; al escribir, en el mismo sitio aparece «Guardar gasto». Al entrar se levanta y las barras del símbolo de la pantalla se alinean. AA medido en claro y oscuro (`contrast.test.ts`).

### 0.2 bis Calendario (`src/features/calendar`)

Una pestaña con todo lo que tiene fecha en tus grupos: gastos, recibos fijos, pagos tuyos, plazos y repasos.

| Pieza | Qué dice |
| --- | --- |
| Dos barras bajo el día | Las del logo: arriba tu parte, abajo la de los demás, con su proporción exacta de ese día |
| Azul / cielo | Ya cuenta / recibo por llegar. Lo que espera decisión no mueve las barras |
| Punto | Te toca algo: decidir, confirmar un cobro o añadir un recibo |
| Aro | Hay algo, sin importe de gasto (un pago, un repaso) |
| Titular | El periodo y «Lo tuyo». Por llegar y otra divisa, aparte: nunca se suman |

- **Semana**, lista por días. **Mes**, cuadrícula y debajo el día elegido. **Año**, doce filas con la misma escala. Tocar baja un nivel: año, mes, día, gasto.
- Todo va en la dirección (`calendarHref`): `/calendario?vista=mes&dia=2026-12-18&grupos=…&tipos=…`. Sin importes ni conceptos. La fecha de un gasto (`DateLink`) y «Ver en el calendario», en los Recibos de un grupo, llevan ahí. **No hay otro calendario:** `/grupos/[id]/calendario` redirige a este, filtrado.
- Los filtros se abren en su sitio y el botón dice cuántas cosas quedan. Un día vacío ofrece lo siguiente.
- Deslizar de lado pasa de periodo siguiendo el dedo; con movimiento reducido, solo un fundido. Con importes ocultos, las barras se igualan.
- Rutas valoradas (Claude): puntos de color por grupo, 6 (arcoíris, y no dice cuánto); mapa de calor, 7 (juzga el gasto y es de cualquiera); agenda sin cuadrícula, 7,5 (clara, pero sin forma de mes; se queda como «Semana»); **las barras del logo en cada día, 9**.
- Autoevaluación sobre capturas, no es una aprobación: Mes 9,1 · Semana 9 · Año 9 · Filtros 9. Falta un móvil real.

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
| Portada del grupo: la cifra sola, enorme, sobre papel | 7,5: se lee, pero no dice por qué ni es de nadie |
| Portada del grupo: barras por persona como titular | 7: con dos personas repite la cifra y con seis no se lee en 3 s. Se queda en «Por qué» |
| Portada del grupo: frase, cifra y las barras de la «C» como medidor | **Elegida, 9**: la marca mide algo y el «=» aparece solo al quedar en paz |
| Nuevo gasto: el asa de reparto arriba y el resto en listas plegadas | 7,5: enseña lo avanzado a quien solo quiere apuntar una compra |
| Nuevo gasto: paso a paso con teclado numérico propio | 7,8: rápido para el importe, lento para lo demás, y duplica el teclado del móvil |
| Nuevo gasto: hoja corta y las barras de la «C» como puerta al reparto | **Elegida, 9**: las barras ya dicen cómo queda antes de abrirlas |

### 0.5 Imágenes

`node scripts/marca/generar.cjs [carpeta]` saca del código el icono, las portadas de arranque, los de la web, la tarjeta de
enlace y, si se le da una carpeta, el kit suelto en SVG y PNG. No se retocan a mano.

### 0.6 Autoevaluación

Claude, sobre capturas; no es una aprobación. Grupo 9,3 · Grupos 9 · Gasto 9 · Repartir 9,1 · Liquidar 9 · Saldos 9 · Bienvenida
9 · Invitación 9 · Película 9,2 · Estadísticas 8,8 (la barra pequeña queda en un punto; se entiende por la cifra) · Movimientos
8,7 (lista correcta, sin momento propio). Falta verlo en un móvil real.

## 1. Auditoría visual de partida (sin tocar código)

Capturas «antes»: `capturas/diseno/antes/` (móvil 390 px y escritorio 1280 px, 8 pantallas cada una).

| Qué se vio                                                                                               | Juicio                                                  |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Identidad correcta: fondo tiza, pino, alba, Onest, títulos grandes y etiquetas en mayúscula con tracking | Se mantiene tal cual                                    |
| El logo era un dibujo fijo (`Logo`, `AnimatedLogo`) y solo aparecía en vacíos y al liquidar              | El símbolo no trabajaba: era decoración                 |
| Movimiento con tres duraciones sin nombre ni curvas propias                                              | Correcto pero genérico                                  |
| Al liquidar: el logo se separaba y volvía, igual que en un estado vacío                                  | El momento más importante no se distinguía de los demás |
| Aceptar un gasto terminaba en un aviso de texto                                                          | Sin cierre visible                                      |
| El saldo del grupo no decía nada del estado del grupo (pendientes, falta liquidar)                       | Información escondida en otra pantalla                  |
| Sin forma de ocultar importes delante de otros                                                           | Privacidad solo en el servidor, no en la pantalla       |
| Demo estática: se lee, no se prueba                                                                      | No enseña lo que hace distinta a la app                 |

## 2. Proceso creativo

### Cinco rutas (diverger)

| Ruta                   | Idea                                                                               | Claridad | Marca | Coste | Riesgo de confianza                 | Nota   |
| ---------------------- | ---------------------------------------------------------------------------------- | -------- | ----- | ----- | ----------------------------------- | ------ |
| A. Círculo vivo        | El logo es un instrumento: su corte, separación y desalineado dibujan datos reales | 5        | 5     | 3     | Bajo (dibuja lo que ya es cierto)   | **23** |
| B. Papel y tinta       | Tickets que se rompen en partes, sellos de tinta al aceptar                        | 3        | 3     | 2     | Medio (metáfora de «romper»)        | 13     |
| C. Balanza             | Una balanza que se equilibra al liquidar                                           | 3        | 1     | 3     | Alto (parece juicio entre personas) | 10     |
| D. Tipografía cinética | Cifras enormes que ruedan; todo lo demás quieto                                    | 4        | 3     | 4     | Bajo                                | 18     |
| E. Órbitas             | Avatares orbitando el círculo según lo que aportan                                 | 2        | 4     | 2     | Alto (ranking de quién paga más)    | 10     |

Combinación elegida: **A + D**, con el sello de B traducido a A (sin papel ni tinta). C y E se descartan (ver §6).

### Tres rondas

1. **Diverger**: el círculo hace de todo (reparto, estado, sello, clímax, velo, carga, vacío, icono, tarjetas, marca de agua).
2. **Criticar como enemigo**: «el área no es exacta, 70/30 parece 60/40» → el corte se calcula por área real (`chordHeight`, probado). «Animar el corte redibuja el SVG y no va a 60 fps» → cada mitad es un disco entero dentro de una ventana recortada; solo se mueven transformaciones. «Celebrar un pago parcial miente» → «al día» solo si el pago salda toda la deuda entre esas dos personas. «Un círculo separado culpa a alguien» → nunca se asocia a una persona, solo al grupo.
3. **Simplificar**: un componente (`SplitCircle`) con tres números (`fraction`, `apart`, `shift`) y un interruptor (`settle`). Tres vibraciones. Cuatro curvas.

Reparto del esfuerzo: 80 % excelencia sobria en todas las pantallas, 20 % en un momento héroe por pantalla, como mucho un foco alba por pantalla.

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
| `BrandIcon`                       | Los diez del kit, `ver` y `abierto`, trazo de 1,6 px. Saldos a la vista: candado abierto; ocultos: cerrado |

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

`SplitCircle({ size, fraction, apart, shift, settle, label })`

- **fraction**: parte de arriba sobre el total. El área de cada mitad es exacta (búsqueda binaria sobre el área del segmento circular; prueba en `geometry.test.ts`).
- **apart**: separación vertical. Se calcula con raíz (`pendingGap`) para que lo poco pendiente ya se note y lo mucho no desborde.
- **shift**: desalineado horizontal: falta liquidar.
- **settle**: encaje con el muelle del clímax.
- Solo `transform`. Con «reducir movimiento» salta al estado final.
- Sin `label` es decorativo y se oculta a lectores de pantalla.

| Uso                  | Dónde                                    | Qué dibuja                                                                           |
| -------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------ |
| Indicador de reparto | Nuevo gasto, junto a «Cuadra al céntimo» | Tu parte frente al total. Si el reparto no cuadra, las mitades se separan            |
| Estado del grupo     | Tarjeta «Tú» del grupo, demo             | Separado = gastos pendientes de aceptar; desalineado = falta liquidar; logo = al día |
| Sello de aprobación  | Detalle del gasto al aceptar             | Encaje + tu parte entrando en el saldo con cuentakilómetros                          |
| Clímax de liquidar   | Liquidar, demo                           | Llegan separadas y desalineadas y encajan. «Al día» solo si se saldó todo            |
| Velo de privacidad   | Modo discreto                            | El círculo se cierra para no delatar el estado del grupo                             |
| Resumen del mes      | Estadísticas                             | Cerrado si el grupo está al día                                                      |
| Apertura             | Bienvenida, paso 1                       | Las mitades llegan de lejos y forman el logo                                         |
| Vacíos               | `EmptyState`                             | Respira una vez                                                                      |

`groupCircleState` (probado) calcula `apart` y `shift` desde saldos y gastos reales. Nunca compara personas.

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

| Idea                                                | Motivo                                                                                          |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Balanza que se equilibra                            | Convierte un reparto en un juicio entre personas                                                |
| Cubo 3D, semitono, fondos rojo o azul (referencias) | Fuera de la paleta; el 3D se usa solo sobre el círculo y la tarjeta final                       |
| Halo iridiscente (referencia)                       | Es un degradado: prohibido por la marca                                                         |
| Avatares en órbita según lo que aportan             | Es un ranking: humilla a quien aporta menos (coparentalidad, pisos)                             |
| Confeti o fuegos al liquidar                        | Gamifica una deuda; el clímax es el encaje y la palabra «al día»                                |
| Rachas, puntos, insignias por aceptar rápido        | Patrón de enganche sin valor; presiona en temas sensibles                                       |
| Celebrar cualquier pago                             | Mentiría en pagos parciales                                                                     |
| Deslizar para aceptar                               | Riesgo de aceptar sin querer; aceptar sigue siendo un botón y rechazar exige motivo             |
| Cifras que cuentan desde 0 al abrir                 | Enseña importes falsos de paso; el cuentakilómetros solo rueda cuando el valor cambia de verdad |
| Tarjetas que se rompen en trozos                    | Bonito, pero lee como «romper» la relación; y cuesta 60 fps en web                              |

## 7. Pruebas del criterio de salida

| Prueba                                                   | Resultado                                                                                                      | Cómo se comprobó                                         |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| 5 segundos: se entiende qué es y el estado               | Sí en demo: saldo, círculo de estado y «para quedar en paz» en la primera pantalla                             | Capturas `despues/movil-02-demo.png`                     |
| Captura: una pantalla se puede compartir sin explicación | Sí: el clímax «Todo el piso, al día»                                                                           | `despues/movil-05-al-dia.png`                            |
| Bucle: hay un motivo sano para volver                    | Aceptar gastos y quedar al día; sin rachas ni avisos de culpa                                                  | Revisión de copia                                        |
| Memoria: un gesto que se recuerda                        | El círculo que encaja                                                                                          | Igual en apertura, sello y clímax                        |
| Contención: un foco alba por pantalla                    | Sí; el alba solo en la mitad del círculo y el aviso de demo                                                    | Capturas                                                 |
| Confianza: dinero exacto, nada falso                     | Corte por área exacta; «al día» solo si es cierto; demo siempre marcada; importes nunca intermedios inventados | `geometry.test.ts`, `groupState.test.ts`, `data.test.ts` |
| Copia: castellano claro, sin culpa                       | Sí, revisada en `es.ts` y `en.ts`                                                                              | Revisión                                                 |

Accesibilidad: axe WCAG 2.1 AA sin incidencias en 11 pantallas (claro y oscuro, 390 px). Con «reducir movimiento» la demo completa funciona sin animaciones (`despues/reducido-*.png`).

No verificable desde este entorno: 60 fps medidos en un móvil real, vibraciones, y las pantallas de grupo con datos reales (el contenedor no llega a Supabase). Hay que comprobarlo en un móvil.

## 8. Rediseño de la experiencia (22/12)

### 8.1 Diagnóstico del punto de partida

Base: rama `diseno-kit-marca` (PR 13), que ya incluye el kit de marca. 21 pantallas y estados, en 390 × 844 y
1280 × 800, con datos inventados servidos por el plató (`scripts/plato/`).

![Móvil 1](docs/diseno/antes-movil-1.jpg)
![Móvil 2](docs/diseno/antes-movil-2.jpg)
![Móvil 3](docs/diseno/antes-movil-3.jpg)
![Escritorio](docs/diseno/antes-escritorio.jpg)

De 0 a 10. El movimiento se juzga por el código y por la demo, no en un móvil real.

| Pantalla                | Jerarquía | Tipografía | Color | Espaciado | Originalidad | Movimiento | Claridad | Deseo | Media |
| ----------------------- | --------- | ---------- | ----- | --------- | ------------ | ---------- | -------- | ----- | ----- |
| Bienvenida              | 7         | 7          | 8     | 6         | 7            | 7          | 7        | 6     | 6,9   |
| Acceso y registro       | 5         | 5          | 6     | 5         | 2            | 2          | 7        | 2     | 4,3   |
| Grupos                  | 4         | 5          | 6     | 5         | 2            | 3          | 4        | 2     | 3,9   |
| Grupos vacío            | 6         | 5          | 6     | 4         | 4            | 4          | 7        | 3     | 4,9   |
| Detalle de grupo        | 7         | 7          | 8     | 6         | 6            | 7          | 7        | 6     | 6,8   |
| Aprobar                 | 4         | 4          | 6     | 4         | 2            | 5          | 6        | 2     | 4,1   |
| Nuevo gasto             | 4         | 4          | 6     | 5         | 2            | 4          | 6        | 2     | 4,1   |
| Registrar pago          | 3         | 4          | 6     | 5         | 2            | 5          | 5        | 2     | 4,0   |
| Movimientos (sin banco) | 4         | 4          | 6     | 5         | 2            | 2          | 6        | 2     | 3,9   |
| Actividad               | 5         | 5          | 6     | 5         | 2            | 4          | 6        | 2     | 4,4   |
| Privacidad y ajustes    | 4         | 4          | 6     | 5         | 2            | 4          | 6        | 2     | 4,1   |
| Baja de cuenta          | 5         | 5          | 5     | 4         | 2            | 2          | 7        | 2     | 4,0   |

**Por qué parece una plantilla**

1. **Grupos es la primera pantalla y no dice nada.** Tres tarjetas idénticas con un icono genérico en un cuadradito
   menta, «Piso · 3 personas · EUR» y una flecha. No hay ni un importe ni un estado.
2. **La misma tarjeta blanca para todo.** Quién pagó, reparto, aceptación, recibo y ajustes van en cajas iguales. En
   Aprobar hay cuatro seguidas; el ojo no sabe cuál importa.
3. **El círculo es un sello de 72 px en una esquina.** En Acceso, Aprobar, Actividad y Perfil no aparece o es el logo.
   Si se quita, la app podría ser de cualquiera.
4. **Aprobar es un formulario.** El importe compite con el concepto, tu parte (lo único que te afecta) es una línea
   más en la tercera caja, y antes de los botones hay cuatro avisos.
5. **Titulares de 32 px para todo.** «Perfil», «Movimientos» y «Registrar pago» pesan lo mismo que un saldo.
6. **Registrar pago pregunta lo que la app ya sabe.** Quién paga, quién cobra y cuánto salen de los saldos.
7. **Escritorio es el móvil estirado**: una columna de 560 px y dos tercios de pantalla vacíos.
8. **Defecto real:** en móvil web, los rótulos de la barra inferior salen cortados por abajo.

Lo que se conserva: la paleta, Onest, el corte por área exacta, el campo de color que sale del círculo, el
cuentakilómetros y el tono de los textos.

### 8.2 Tres direcciones para la pantalla del grupo

Se elige el detalle de grupo como pantalla principal porque es la única donde coinciden saldo, aprobación, reparto y
liquidación. Las tres leen los mismos datos con los mismos hooks.

![Direcciones en móvil](docs/diseno/direcciones-movil.jpg)
![Direcciones en escritorio](docs/diseno/direcciones-escritorio.jpg)

|                        | A. Editorial cálida                                   | B. Objeto vivo                                                | C. Calma premium               |
| ---------------------- | ----------------------------------------------------- | ------------------------------------------------------------- | ------------------------------ |
| Composición            | Portada de revista, círculo a sangre, índice por días | El círculo es la interfaz: arriba tu saldo, abajo lo que toca | Una cifra, una frase, un punto |
| Tipografía             | SemiBold gigante, céntimos volados                    | SemiBold ajustada al ancho del círculo                        | Regular grande, sin titulares  |
| Movimiento             | Las filas entran en orden                             | Bajas tu mitad con el dedo hasta juntarlas                    | Un fundido                     |
| Deseo                  | 9                                                     | 9                                                             | 6                              |
| Firma                  | 8                                                     | 10                                                            | 3                              |
| Jerarquía              | 7                                                     | 9                                                             | 9                              |
| Tipografía y espaciado | 9                                                     | 8                                                             | 8                              |
| Color                  | 8                                                     | 9                                                             | 9                              |
| Movimiento             | 6                                                     | 9                                                             | 6                              |
| Claridad               | 7                                                     | 9                                                             | 9                              |
| Contención             | 7                                                     | 8                                                             | 10                             |
| **Media**              | **7,6**                                               | **8,9**                                                       | **7,5**                        |

**Elegida: B** (Sergio, 22/12), con dos préstamos: el índice por días con líneas finas de A en lugar de tarjetas, y la norma de C
de un solo foco. A es la mejor lámina, pero el círculo es ilustración y no dice qué tocar. C es la más clara, pero sin
el logo podría ser de cualquiera. En B el logo contesta a las dos preguntas del producto: cómo estoy y qué me toca.

El gesto de B **no acepta ni paga**: juntar las mitades abre el paso siguiente, que se confirma en su pantalla. Se
mantiene así el descarte de «deslizar para aceptar» (§6). Tocar la mitad de abajo hace lo mismo sin gesto.

### 8.3 Sistema extraído

**La regla.** Arriba, en pino, lo tuyo o lo hecho. Abajo, en melocotón, la otra parte o lo único que queda por hacer. El
corte tiene siempre el área exacta de los importes, y las mitades cuentan el estado con su posición:

| Posición                          | Significa                      |
| --------------------------------- | ------------------------------ |
| Abierto (`open`)                  | Hay algo pendiente             |
| Desalineado (`shift`)             | Falta liquidar                 |
| Cerrado                           | Cuenta, o el grupo está al día |
| Gris (`off`)                      | Rechazado: no cuenta           |
| Solo el contorno abajo (`veiled`) | Oculto, o el grupo no lo ve    |

**El gesto.** Bajar la mitad de arriba hasta tocar la otra **abre** el paso siguiente. Nunca acepta, paga ni comparte.
Tocar la mitad de abajo hace lo mismo, y el botón de la barra inferior sigue ahí. Solo la demo, con datos inventados,
simula el resultado.

| Pieza                                                       | Para qué                                                                                                                   |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `LivingCircle`                                              | El círculo como interfaz: dos mitades pulsables y el gesto                                                                 |
| `CircleFace`                                                | Texto dentro de una mitad: etiqueta, cifra o palabra ajustada a la cuerda, línea. Por debajo de 84 px no se escribe dentro |
| `GroupCircle`, `ExpenseCircle`, `PayCircle`, `BudgetCircle` | El círculo de cada pantalla, alimentado por las funciones puras de saldos                                                  |
| `DuoCircle`                                                 | Círculo que solo cuenta algo: dos lados, sin gesto ni acción                                                               |
| `nextStep`                                                  | Qué toca ahora en un grupo: decidir, pagar, cobrar o nada (con pruebas)                                                    |
| `BalanceHorizon`                                            | Saldos: cúpulas (se les debe) y cuencos (deben), con área proporcional                                                     |
| `Section`, `Rule`                                           | Apartado sin caja: etiqueta en mayúsculas y línea fina. Sustituye a la tarjeta                                             |
| `FormHead`                                                  | Titular con un círculo que se cierra a medida que el formulario queda completo                                             |
| `Screen dock`                                               | Barra inferior fija con la acción principal                                                                                |

**Composición.** Un titular `display` (40/44), un círculo, una lista. El círculo ocupa casi todo el ancho en móvil; en
escritorio va a la izquierda y la lista a la derecha. Las tarjetas blancas quedan para avisos pasajeros y recibos. Un
solo foco melocotón por pantalla.

**Movimiento.** Se mueve el círculo y nada compite con él. Solo `transform` y `opacity`. Con movimiento reducido salta al
estado final, con la misma composición y los mismos avisos.

**Modo discreto.** El corte pasa a la mitad exacta para no delatar proporciones; barras y cúpulas también se igualan.

### 8.4 Rúbrica, pantalla a pantalla

![Después, móvil 1](docs/diseno/despues-movil-1.jpg)
![Después, móvil 2](docs/diseno/despues-movil-2.jpg)
![Después, móvil 3](docs/diseno/despues-movil-3.jpg)
![Después, escritorio](docs/diseno/despues-escritorio.jpg)
![Después, oscuro](docs/diseno/despues-oscuro.jpg)

**Cómo leer esta tabla.** Las notas son una autoevaluación de quien ha hecho el diseño, sobre capturas y sobre la web en
marcha. No las ha puesto un usuario. «Movimiento» se juzga en navegador: **no se ha probado en un móvil real**, así que
los 60 fps, la vibración y el tacto del gesto están por confirmar.

| Pantalla                      | Antes | Deseo | Firma | Jerarquía | Tipografía y espaciado | Color | Movimiento (web) | Claridad | Contención |
| ----------------------------- | ----- | ----- | ----- | --------- | ---------------------- | ----- | ---------------- | -------- | ---------- |
| Bienvenida y demo             | 6,9   | 9     | 10    | 9         | 9                      | 9     | 9                | 9        | 9          |
| Acceso y registro             | 4,3   | 9     | 9     | 9         | 9                      | 9     | 9                | 9        | 9          |
| Grupos                        | 3,9   | 9     | 10    | 9         | 9                      | 9     | 9                | 9        | 9          |
| Detalle de grupo              | 6,8   | 10    | 10    | 10        | 9                      | 10    | 9                | 9        | 9          |
| Aprobar                       | 4,1   | 9     | 10    | 10        | 9                      | 9     | 9                | 10       | 9          |
| Nuevo gasto                   | 4,1   | 9     | 10    | 9         | 9                      | 9     | 9                | 9        | 9          |
| Registrar pago                | 4,0   | 9     | 10    | 9         | 9                      | 9     | 9                | 10       | 9          |
| Saldos                        | –     | 9     | 10    | 9         | 9                      | 9     | 9                | 9        | 9          |
| Movimientos                   | 3,9   | 9     | 9     | 9         | 9                      | 9     | 9                | 9        | 9          |
| Actividad                     | 4,4   | 9     | 9     | 9         | 9                      | 9     | 9                | 10       | 9          |
| Privacidad y perfil           | 4,1   | 9     | 10    | 9         | 9                      | 9     | 9                | 9        | 9          |
| Baja de cuenta                | 4,0   | 9     | 10    | 9         | 9                      | 9     | 9                | 10       | 9          |
| Presupuesto y estadísticas    | –     | 9     | 10    | 9         | 9                      | 9     | 9                | 9        | 9          |
| Reglas, recurrentes e informe | –     | 9     | 9     | 9         | 9                      | 9     | 9                | 9        | 9          |
| Ajustes del grupo             | –     | 8     | 8     | 9         | 9                      | 9     | 9                | 9        | 9          |

**Segunda vuelta.** Ajustes, reglas, recurrentes e informe se quedaron en 8 de deseo y 7 de firma porque eran formularios
sin nada que contar. No se les puso un círculo de adorno: cada uno contesta la pregunta con la que se entra.

| Pantalla    | Arriba                                        | Abajo                                                                                      |
| ----------- | --------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Reglas      | Lo que cuenta sin preguntar («Hasta 20,00 €») | Lo que necesita permiso                                                                    |
| Recurrentes | Tu parte fija al mes, al céntimo              | La de los demás                                                                            |
| Informe     | El grupo ve el historial                      | Contorno si nadie de fuera lo ve; cuántos faltan por aprobar; o quién lo ve y hasta cuándo |
| Ajustes     | El círculo se abre con cambios sin guardar    | Se cierra al guardar; el botón solo aparece entonces                                       |

Si las reglas generales no caben en una frase (`mixed`), no hay círculo: mejor nada que una simplificación falsa.

![Segunda vuelta](docs/diseno/despues-ajustes.jpg)

### 8.5 Comprobado y sin comprobar

- Pruebas del repo, tipos y lint, sin fallos.
- axe (WCAG 2.1 A y AA) en 40 pantallas y estados, a 320 px, claro y oscuro: sin incidencias ni desbordes.
- Nombres largos, importes de cinco cifras, modo discreto y movimiento reducido: revisados en capturas.
- El gesto, en navegador con ratón: abre la pantalla del gasto y no llama a ninguna función de aceptar.
- En 320 × 568 el texto de la bienvenida se lee desplazando; círculo y botones están siempre a la vista.
- **Sin comprobar:** móvil real (60 fps, vibración, gesto con el dedo, lector de pantalla) y datos reales de Supabase.

Para repetir las capturas: `scripts/plato/` sirve la web exportada con datos inventados, sin tocar el proyecto real.

## Añadido el 22/12

- **Transición del círculo (retirada al integrar el rediseño, 22/12):** el fundido en círculo desde el dedo competía con el círculo vivo de la fila y del grupo. Queda el elemento compartido de arriba como pendiente.
- **Tarjeta para compartir** (`src/features/stats/ShareCard.tsx`): cuadrada, 1080 × 1080, Tiza con el círculo partido, recuento en Pino y marca. Sin importes, nombres ni conceptos. Captura: `capturas/diseno/tarjeta-compartir.png`.

## 9. Película de introducción (22/12)

Código: `src/features/film/`. Metraje: `assets/film/`. Se ve una vez, tras registrarse, encima de `/primer-grupo`; y desde
Perfil, «Ver la película de easycounts» (`/pelicula`).

### 9.1 El círculo: una regla y ninguna excepción sin nombre

| Corte        | Significa                                                                            | Dónde                                                                        |
| ------------ | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| **Vertical** | La marca, o un avance. No habla de nadie                                             | Cabeceras de formulario (`FormHead`), viaje a la película y toda la película |
| **Tumbado**  | Tú arriba, los demás abajo; o el estado de un grupo. Siempre cuenta algo de personas | Primer grupo, grupo, gasto, pago, lista de grupos                            |

El giro de 90° al aterrizar en «Tu primer grupo» es justo ese cambio de sentido: la marca pasa a ser vosotros dos. En la
mitad de abajo va una persona o varias («Tu pareja», «Tus compis»), **nunca el nombre del grupo**.

Excepción con nombre: el símbolo del kit (icono de la app, `Logo`, pantalla 404, carga) está tumbado. Cambiarlo es rehacer
la identidad y lo decide Sergio.

**Punto final.** El nombre va sin punto en todas partes, también en el cierre de la película, como en el kit. «easycounts»
no tiene ninguna «i», así que no hay punto que pintar de melocotón.

**Paleta, medida en píxeles** (Chrome, 390 × 844; ΔE CIE76 frente al objetivo de la auditoría):

| Pantalla     | Crema            | Verde            | Melocotón        |
| ------------ | ---------------- | ---------------- | ---------------- |
| Saludo       | #F6F6F1 · ΔE 0,7 | #153F36 · ΔE 2,4 | #F2A862 · ΔE 3,4 |
| Metraje      | #F6F6F2 · ΔE 1,1 | #164037 · ΔE 2,7 | #EFA964 · ΔE 3,3 |
| Registro/app | #FAFAF7 · ΔE 2,0 | #1F5442 · ΔE 5,9 | #F2A25C · ΔE 3,2 |

El metraje no tira a negro ni a naranja. La única distancia apreciable es el verde de la interfaz, que es el Pino del kit:
no se toca. Contraste sobre el verde de la película: crema 10,6:1, melocotón 5,8:1.

### 9.2 La película

**Cinco tramos que se ven como uno: 13,4 s medidos** (antes 17,4). Un solo círculo los recorre.

| Tramo   | Qué es                                                                                                      | Duración  |
| ------- | ----------------------------------------------------------------------------------------------------------- | --------- |
| Viaje   | El círculo de «Crea tu cuenta» se despega y crece hasta el primer fotograma (`bridge.tsx`), sobre las rutas | 0,48 s    |
| Saludo  | Nativo: plano técnico y «Hola, {nombre}.». Si el círculo llega dibujado, no se vuelve a dibujar             | 1,7–2,3 s |
| Metraje | Montaje nuevo de 228 fotogramas, sin nombre y sin pista de audio                                            | 9,5 s     |
| Cierre  | Nativo: el círculo de «Estáis al día.» encoge, sale «easycounts» y el lema                                  | 1,5 s     |
| Vuelo   | El círculo gira 90° y aterriza en el de «Tu primer grupo»                                                   | 0,64 s    |

**Qué cambia en el montaje.** Fuera piedra, cristal y metal: no decían nada del producto. «a revolucionar» va junto, sin la
«a» colgando. En el 50/50 pone de quién es cada mitad. «Comparte solo lo que elijas» es ahora una escena: cuatro gastos, uno
viaja al grupo y los demás se apagan. El 100 % suelto pasa a ser ese mismo gasto, «pendiente» hasta que se cierra el anillo y
«aceptado» después. Se conservan «Esto no es una app.», la explosión, la revolución, la colisión y el final.

**Por qué el cierre no es el del vídeo.** Los fotogramas 358–384 traen un parche oscuro sobre el logo, «counts.» con el
borde dentado y un pie falso («EST. 2025»). En nativo queda nítido, y el círculo puede seguir viaje.

**Encuadre.** El texto quemado llega a los lados, así que el fotograma nunca se recorta: cabe entero y el metraje lleva
160 px más arriba y abajo (borde reflejado que se funde al verde) para llenar móviles de hasta 9:20. En pantallas anchas
es una lámina con marcas de corte sobre la retícula, y al margen se encienden las tres ideas.

**Archivos.** `pelicula.webm` (VP9, 2,0 MB), `pelicula.mp4` (H.264, 2,6 MB) y `pelicula-ligera.mp4` (480 px, 0,9 MB, solo con
ahorro de datos o 3G). Se descarga uno, entero, durante el registro. En iOS y Android el MP4 va dentro de la app. No
volver a comprimirlos: partir siempre del original.

**Versión nativa** (movimiento reducido, inglés, o si el metraje falla o el navegador no deja reproducir): mismo saludo,
manifiesto, tres ideas contadas con el círculo y mismo cierre. Con movimiento reducido no avanza sola.

**Excepción a las reglas de la marca.** Es el único sitio con brillos, partículas y movimiento de más de 900 ms. Los tonos
`film` de `tokens.ts` están medidos en el metraje y no se usan fuera.

**Llegada: el primer grupo** (`/primer-grupo`). Una decisión por pantalla: para qué, uno o varios → cómo se llama
cada grupo (sugerencia ya escrita) → listo. Con uno, «Invitar ahora» y «Apuntar el primer gasto»; con varios, «Ver mis grupos». El círculo no se mueve de sitio en los tres pasos y nada se pinta
encima de nada. No hay «Saltar» ni divisas (Sergio, 27/12); si falla la red, sale «Ver mis grupos». «Más opciones» abre el resto de tipos.

### 9.3 Registro e invitación

- **Registro:** Apple y Google arriba en cuanto estén activos; tres campos, sin datos de ejemplo; cada campo avisa al salir de
  él y el aviso ocupa un sitio reservado, así que el botón no se mueve. Una línea legal con dos enlaces. Novedades y métricas
  no se preguntan: se activan en Ajustes.
- **Invitar:** arriba, la misma tarjeta que verá la otra persona. Los valores por defecto se leen en una línea; rol (con su
  explicación entera), caducidad y aprobación se abren si se quieren cambiar. En coparentalidad, tener el enlace no basta.

**Medición.** `intro_started`, `intro_completed`, `intro_skipped` (con el segundo, de 0 a 20) y, en `group_created`, cómo acabó
la película (`completed`, `skipped`, `none`). Solo de quien da permiso. Regla: si quien la ve entera crea su primer grupo
menos que quien la salta, o si más de la mitad salta antes del segundo 6, se acorta. Son dos grupos que se eligen solos: es una
señal, no una prueba.

**Sin comprobar:** móvil real (iOS y Android), lector de pantalla y Safari.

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

## 20. Finanzas personales (29/12/2026)

- El símbolo cuenta el mes: arriba «Entra», abajo «Sale», con largo proporcional. El titular dice lo que queda y cada cifra de debajo se abre y enseña de qué está hecha. Es el único foco de la pantalla.
- Una sola acción principal por vista. En Límites se toca la fila, sin botones repetidos; en Metas, «Apartar» manda y «Quitar» vive dentro de «Editar».
- Pasarse de un límite: azul noche y palabras, nunca rojo. En modo discreto las barras tampoco enseñan la proporción.
- Autoevaluación de Claude con capturas, no de personas usuarias: Este mes 9,2 · Fijos 9 · Límites 9 · Metas 9 · Año 9 · Apuntar 9 · entrada en Yo 9. Límite conocido: a 320 px la pestaña «Año» queda cortada (se desplaza de lado).

## 21. Revisión final (29/12/2026)

- **Cargando:** la silueta de la pantalla (`ScreenSkeleton`), no una rueda suelta. **Error:** siempre con «Reintentar».
- **Mes:** un solo selector, `MonthNav`, también en Estadísticas.
- **Fechas en listas de decidir:** «Ayer», «Martes 15»; la fecha con números queda para el detalle y los documentos.
- **Pestañas:** 44 de ancho como mínimo; si no caben, la abierta se desliza hasta verse entera.
- **Categorías:** tres por fila, dos en 320 px, con el nombre entero.
- **Nada se corta con puntos suspensivos** si dice qué te toca: ocupa dos líneas.
