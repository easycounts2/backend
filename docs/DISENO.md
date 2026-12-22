# Diseño y movimiento de easycounts

Fuente de verdad del sistema visual y de movimiento. Lo que aquí se nombra existe en el código:
tokens en `src/theme/tokens.ts`, círculo en `src/components/brand/`, vibración en `src/lib/haptics.ts`.

## 1. Auditoría visual de partida (sin tocar código)

Capturas «antes»: `capturas/diseno/antes/` (móvil 390 px y escritorio 1280 px, 8 pantallas cada una).

| Qué se vio | Juicio |
| --- | --- |
| Identidad correcta: fondo tiza, pino, alba, Onest, títulos grandes y etiquetas en mayúscula con tracking | Se mantiene tal cual |
| El logo era un dibujo fijo (`Logo`, `AnimatedLogo`) y solo aparecía en vacíos y al liquidar | El símbolo no trabajaba: era decoración |
| Movimiento con tres duraciones sin nombre ni curvas propias | Correcto pero genérico |
| Al liquidar: el logo se separaba y volvía, igual que en un estado vacío | El momento más importante no se distinguía de los demás |
| Aceptar un gasto terminaba en un aviso de texto | Sin cierre visible |
| El saldo del grupo no decía nada del estado del grupo (pendientes, falta liquidar) | Información escondida en otra pantalla |
| Sin forma de ocultar importes delante de otros | Privacidad solo en el servidor, no en la pantalla |
| Demo estática: se lee, no se prueba | No enseña lo que hace distinta a la app |

## 2. Proceso creativo

### Cinco rutas (diverger)

| Ruta | Idea | Claridad | Marca | Coste | Riesgo de confianza | Nota |
| --- | --- | --- | --- | --- | --- | --- |
| A. Círculo vivo | El logo es un instrumento: su corte, separación y desalineado dibujan datos reales | 5 | 5 | 3 | Bajo (dibuja lo que ya es cierto) | **23** |
| B. Papel y tinta | Tickets que se rompen en partes, sellos de tinta al aceptar | 3 | 3 | 2 | Medio (metáfora de «romper») | 13 |
| C. Balanza | Una balanza que se equilibra al liquidar | 3 | 1 | 3 | Alto (parece juicio entre personas) | 10 |
| D. Tipografía cinética | Cifras enormes que ruedan; todo lo demás quieto | 4 | 3 | 4 | Bajo | 18 |
| E. Órbitas | Avatares orbitando el círculo según lo que aportan | 2 | 4 | 2 | Alto (ranking de quién paga más) | 10 |

Combinación elegida: **A + D**, con el sello de B traducido a A (sin papel ni tinta). C y E se descartan (ver §6).

### Tres rondas

1. **Diverger**: el círculo hace de todo (reparto, estado, sello, clímax, velo, carga, vacío, icono, tarjetas, marca de agua).
2. **Criticar como enemigo**: «el área no es exacta, 70/30 parece 60/40» → el corte se calcula por área real (`chordHeight`, probado). «Animar el corte redibuja el SVG y no va a 60 fps» → cada mitad es un disco entero dentro de una ventana recortada; solo se mueven transformaciones. «Celebrar un pago parcial miente» → «al día» solo si el pago salda toda la deuda entre esas dos personas. «Un círculo separado culpa a alguien» → nunca se asocia a una persona, solo al grupo.
3. **Simplificar**: un componente (`SplitCircle`) con tres números (`fraction`, `apart`, `shift`) y un interruptor (`settle`). Tres vibraciones. Cuatro curvas.

Reparto del esfuerzo: 80 % excelencia sobria en todas las pantallas, 20 % en un momento héroe por pantalla, como mucho un foco alba por pantalla.

## 3. Tokens

### Movimiento (`motion`, `curves`, `climaxSpring`, `circle`)

| Token | Valor | Para qué |
| --- | --- | --- |
| `motion.fast` | 150 ms | Pulsar, cambiar color |
| `motion.base` | 240 ms | Aparecer, desaparecer, cifras del cuentakilómetros |
| `motion.slow` | 420 ms | Corte del círculo al cambiar el reparto, contadores |
| `motion.climax` | 900 ms | Solo liquidar. Único caso por encima de 450 ms |
| `motion.reduced` | 150 ms | Fundido que sustituye a todo con «reducir movimiento» |
| `curves.reparto` | (0.2, 0.8, 0.2, 1) | Cambios de importe: responde ya, se posa |
| `curves.encaje` | (0.34, 1.36, 0.64, 1) | Algo queda decidido: un rebase pequeño y quieto |
| `curves.velo` | (0.65, 0, 0.35, 1) | Ocultar y desvelar |
| `curves.salida` | (0.4, 0, 1, 1) | Lo que se va |
| `climaxSpring` | damping 16, stiffness 140 | Las mitades encajan al liquidar sin oscilar más de una vez |
| `circle.gap` | 0,10 del diámetro | La línea del logo (4/40) |
| `circle.apart` | 0,18 | Separación máxima con pendientes |
| `circle.shift` | 0,12 | Desalineado máximo si falta liquidar |

### Vibración (`haptic`)

`paso` (seleccionar), `sello` (aceptar), `aldia` (liquidar). En web no hace nada y nunca bloquea una acción.

### Color, letra y forma: el kit de marca del Drive manda

Fuente: Drive compartido, Marketing > Kit de marca EasyCounts (`easycounts-tokens.json` y la guía). Los valores de `tokens.ts` son los del kit, claro y oscuro.

| Token | Qué es |
| --- | --- |
| `fields` | Campos de color enteros, como las piezas de campaña: `tiza`, `menta`, `pino`, `alba` y `velo` (neutro) |
| `type.hero` / `display` / `title` | Onest SemiBold 56 / 40 / 32 con interletraje −4 % / −4 % / −2,5 % |
| `type.label` | 12 px, SemiBold, mayúsculas, +16 % |
| `radius` | 10 campos, 20 tarjetas, 28 paneles de color, píldora en botones |
| `touchShadow` | La única sombra; solo en lo que se toca |
| `BrandIcon` | Los diez iconos del kit, trazo de 1,6 px |

**El color cuenta el estado** (`StatePanel`): menta = hay algo por aceptar, pino = falta liquidar, albaricoque = al día. La etiqueta lo dice también con palabras. Con importes ocultos el panel es neutro, para no delatar el estado. Sin gastos no se celebra nada (menta). Sobre albaricoque el símbolo va en versión monocroma: las dos mitades, ya iguales.

**Rojo**: solo errores y acciones destructivas. Ni deudas ni presupuestos superados.

Diferencias a propósito con el kit: el lema de la app sigue siendo «Tus cuentas, claras. Sin discutir.» (el kit dice «Comparte gastos, no tensiones.»); titulares de pantalla a 32 px en vez de 34 e interlineado de 24 en vez de 26, para que quepa más en el móvil.

#### Rutas valoradas para llevar el kit a la app

Puntos de 1 a 5 en originalidad, claridad en 5 s, emoción, memorabilidad, simplicidad y potencial de compartirse.

| Ruta | O | C | E | M | S | P | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A. El saldo es un cartel y su color es el estado | 5 | 5 | 4 | 5 | 4 | 5 | **28** |
| B. Bienvenida como tres historias a pantalla completa | 3 | 5 | 4 | 4 | 5 | 5 | **26** |
| C. El color sale del círculo y llena la superficie | 5 | 4 | 5 | 5 | 4 | 4 | **27** |
| D. Solo ajustar valores (colores, letra, radios) | 1 | 3 | 1 | 1 | 5 | 1 | 12 |
| E. Medias lunas gigantes de fondo en cada pantalla | 3 | 2 | 3 | 3 | 2 | 4 | 17 |

Se combinan A, B y C sobre la base de D. E se descarta: decora sin contar nada. En la ronda de simplificar se quitaron la segunda animación de la demo al pagar, la etiqueta que repetía «al día» y el texto de bienvenida que repetía la rueda.

## 4. El círculo partido como sistema

`SplitCircle({ size, fraction, apart, shift, settle, label })`

- **fraction**: parte de arriba sobre el total. El área de cada mitad es exacta (búsqueda binaria sobre el área del segmento circular; prueba en `geometry.test.ts`).
- **apart**: separación vertical. Se calcula con raíz (`pendingGap`) para que lo poco pendiente ya se note y lo mucho no desborde.
- **shift**: desalineado horizontal: falta liquidar.
- **settle**: encaje con el muelle del clímax.
- Solo `transform`. Con «reducir movimiento» salta al estado final.
- Sin `label` es decorativo y se oculta a lectores de pantalla.

| Uso | Dónde | Qué dibuja |
| --- | --- | --- |
| Indicador de reparto | Nuevo gasto, junto a «Cuadra al céntimo» | Tu parte frente al total. Si el reparto no cuadra, las mitades se separan |
| Estado del grupo | Tarjeta «Tú» del grupo, demo | Separado = gastos pendientes de aceptar; desalineado = falta liquidar; logo = al día |
| Sello de aprobación | Detalle del gasto al aceptar | Encaje + tu parte entrando en el saldo con cuentakilómetros |
| Clímax de liquidar | Liquidar, demo | Llegan separadas y desalineadas y encajan. «Al día» solo si se saldó todo |
| Velo de privacidad | Modo discreto | El círculo se cierra para no delatar el estado del grupo |
| Resumen del mes | Estadísticas | Cerrado si el grupo está al día |
| Apertura | Bienvenida, paso 1 | Las mitades llegan de lejos y forman el logo |
| Vacíos | `EmptyState` | Respira una vez |

`groupCircleState` (probado) calcula `apart` y `shift` desde saldos y gastos reales. Nunca compara personas.

## 5. Catálogo de transiciones

| Nombre | Qué cuenta | Implementación | Duración | Interrupción | Reducir movimiento |
| --- | --- | --- | --- | --- | --- |
| Reparto vivo | El corte se mueve al cambiar importes o personas | `SplitCircle` `fraction`, `curves.reparto` | 420 ms | Retoma desde donde esté (shared value) | Salta |
| Separación por pendiente | Hay algo por aceptar | `apart`, `curves.encaje` | 240 ms | Igual | Salta |
| Sello | Aceptado | `ApprovalSeal`: encaje + `Odometer` de 0 a tu parte + `haptic('sello')` | 150 + 240 ms | Cada cifra retoma | Cifra final, sin rodar |
| Cuentakilómetros | Un importe cambia | `Odometer`: cada cifra es una columna 0–9 que se desplaza; de derecha a izquierda, 30 ms entre cifras | ≤ 420 ms | Retoma | Cambia sin rodar |
| Clímax «al día» | Deuda saldada | `SettleMoment`: muelle `climaxSpring`, etiqueta con fundido a mitad + `haptic('aldia')` | ≤ 900 ms | El muelle retoma | Estado final y vibración |
| Pago parcial | Se acercan, no cierran | `SettleMoment cleared={false}` | 240 ms | Retoma | Salta |
| Apertura | Promesa de marca | `OpeningMark` | ≤ 900 ms, una vez | — | Logo quieto |
| Velo | Ocultar importes | `useDiscreet` + `useMoney`: importes a «•••,•• €» y el círculo se cierra | 240 ms | Inmediata | Igual |
| Respiro | Vacío o carga | `AnimatedLogo` sobre `SplitCircle` | 240 ms | Se cancela al desmontar | Quieto |
| Pliegue 3D | Las mitades se abren como tapas sobre la línea del corte y se cierran al encajar | `SplitCircle` `fold` (perspectiva + rotateX) | con el muelle | Retoma | Planas |
| Tarjeta final 3D | Cierre y bucle | `EndCard`: entra inclinada 28° y se endereza | 420 ms | — | Fundido |
| Construcción | Exactitud | `OpeningMark`: retícula con «50 %» que se retira | ≤ 1,2 s | — | Sin retícula |
| Rueda de palabras | Para quién es | `WordWheel`: una vuelta y se para (< 5 s, WCAG 2.2.2) | 240 ms por paso | — | Primera palabra quieta |
| Interruptor | Física suave | `BrandSwitch`: muelle corto + `haptic('paso')` | ~250 ms | Retoma | Salta |
| Campo de color | El estado del grupo cambia, o el paso de la bienvenida | `ColorField`: un disco del color nuevo crece desde el círculo hasta llenar la superficie | 420 ms | Empieza de nuevo desde el color asentado | Cambia de golpe |
| Pulsar | Respuesta táctil | `pressScale` 0,97 (ya existente) | 150 ms | — | Sin escala |
| Entrada de listas | Orden de lectura | `MotionItem` (ya existente) | 240 ms | — | Sin desplazamiento |

Pendientes del catálogo pedido, con motivo:
- **Elemento compartido entre pantallas** (el círculo viajando de la lista al detalle): Expo Router y Reanimated 4 no traen transiciones de elemento compartido estables en web; hacerlo a mano rompe la navegación con teclado. Queda para cuando lo soporte la versión nativa.
- **Tarjetas que se parten** y **gráficos que se transforman**: se probaron en papel y se descartaron por ahora (ver §6); las estadísticas ya animan sus barras con `BarFill`.

## 6. Descartado y por qué

| Idea | Motivo |
| --- | --- |
| Balanza que se equilibra | Convierte un reparto en un juicio entre personas |
| Cubo 3D, semitono, fondos rojo o azul (referencias) | Fuera de la paleta; el 3D se usa solo sobre el círculo y la tarjeta final |
| Halo iridiscente (referencia) | Es un degradado: prohibido por la marca |
| Avatares en órbita según lo que aportan | Es un ranking: humilla a quien aporta menos (coparentalidad, pisos) |
| Confeti o fuegos al liquidar | Gamifica una deuda; el clímax es el encaje y la palabra «al día» |
| Rachas, puntos, insignias por aceptar rápido | Patrón de enganche sin valor; presiona en temas sensibles |
| Celebrar cualquier pago | Mentiría en pagos parciales |
| Deslizar para aceptar | Riesgo de aceptar sin querer; aceptar sigue siendo un botón y rechazar exige motivo |
| Cifras que cuentan desde 0 al abrir | Enseña importes falsos de paso; el cuentakilómetros solo rueda cuando el valor cambia de verdad |
| Tarjetas que se rompen en trozos | Bonito, pero lee como «romper» la relación; y cuesta 60 fps en web |

## 7. Pruebas del criterio de salida

| Prueba | Resultado | Cómo se comprobó |
| --- | --- | --- |
| 5 segundos: se entiende qué es y el estado | Sí en demo: saldo, círculo de estado y «para quedar en paz» en la primera pantalla | Capturas `despues/movil-02-demo.png` |
| Captura: una pantalla se puede compartir sin explicación | Sí: el clímax «Todo el piso, al día» | `despues/movil-05-al-dia.png` |
| Bucle: hay un motivo sano para volver | Aceptar gastos y quedar al día; sin rachas ni avisos de culpa | Revisión de copia |
| Memoria: un gesto que se recuerda | El círculo que encaja | Igual en apertura, sello y clímax |
| Contención: un foco alba por pantalla | Sí; el alba solo en la mitad del círculo y el aviso de demo | Capturas |
| Confianza: dinero exacto, nada falso | Corte por área exacta; «al día» solo si es cierto; demo siempre marcada; importes nunca intermedios inventados | `geometry.test.ts`, `groupState.test.ts`, `data.test.ts` |
| Copia: castellano claro, sin culpa | Sí, revisada en `es.ts` y `en.ts` | Revisión |

Accesibilidad: axe WCAG 2.1 AA sin incidencias en 11 pantallas (claro y oscuro, 390 px). Con «reducir movimiento» la demo completa funciona sin animaciones (`despues/reducido-*.png`).

No verificable desde este entorno: 60 fps medidos en un móvil real, vibraciones, y las pantallas de grupo con datos reales (el contenedor no llega a Supabase). Hay que comprobarlo en un móvil.
