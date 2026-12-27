# Plan de la nueva entrada

27/12/2026 · **Propuesta. No hay nada programado.** Cada paso espera el OK de Sergio y va en su propia rama y PR.

Origen: los folios de Sergio del 26/12. Comparado con `main` en `cbbc29a` leyendo el código, sin ejecutar la app.

## Objetivo

Que una persona nueva se registre, diga para qué quiere la app, cree uno o varios grupos y llegue a «Tus grupos» sin
pasos que sobren. Invitar pasa a ser una sugerencia dentro de la app.

## De dónde partimos

| Folio                                             | Hoy en la app                                                                                     | Cambio                                         |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 0. Nombre, correo, términos; Google, email, Apple | `registro.tsx` ya lo tiene. Los botones de Google y Apple salen solo si están activos en Supabase | Casi todo es configuración (`docs/ACTIVAR.md`) |
| 1. «Hola, nombre» y elegir uno o varios           | `primer-grupo.tsx` pregunta «¿Con quién compartes?» y deja elegir uno de siete tipos              | Saludo, texto nuevo y selección múltiple       |
| 1. Sin «Saltar» ni divisas                        | Hay «Saltar e ir a Grupos» y «Elegir también reparto y divisa»                                    | Quitar los dos de esta pantalla                |
| 1. Finanzas personales                            | No existe ese tipo. Solo se puede apuntar a solas dentro de un grupo compartido                   | Tipo nuevo, con migración                      |
| 2. «¿Cómo lo llamamos?», uno o varios             | Un nombre, ya sugerido                                                                            | Un campo por cada tipo elegido                 |
| 3. Invitar, dentro de Grupos                      | Tras crear, el botón principal es «Invitar ahora»                                                 | Entrar en Grupos y sugerirlo allí              |
| «Tus grupos»: arrastrar                           | Va primero donde te toca hacer algo                                                               | Orden propio de cada persona                   |
| «Tus grupos»: foto                                | Los grupos no tienen foto                                                                         | Almacenamiento y permisos nuevos               |
| «Tus grupos»: cambiar nombre                      | Ya se puede, en Ajustes del grupo                                                                 | Atajo desde la lista                           |

## Pasos

### Paso 1. Registro

- **Qué:** activar Google y Apple, y revisar textos y términos.
- **Quién:** Sergio en los paneles; Claude comprueba. Apple necesita la cuenta de desarrollador.
- **Terminado cuando:** una cuenta nueva entra por cada vía en un móvil real.
- **Riesgo:** bajo.

### Paso 2. Elegir para qué

- **Qué:** «Hola, nombre», la pregunta, los tipos en selección múltiple y un botón fijo abajo. Fuera «Saltar» y divisas.
- **Texto propuesto:** «¿Para qué vas a usar easycounts?». «Plan» se confunde con el plan de pago.
- **Toca:** `primer-grupo.tsx`, `ChipGroup`, `es.ts`, `en.ts`. Sin base de datos.
- **Terminado cuando:** se puede elegir uno o varios, el botón explica qué falta si no hay ninguno y pasan las pruebas.
- **Riesgo:** medio. El círculo de esta pantalla representa «tú y la otra persona»: hay que decidir qué enseña con varios.

### Paso 3. Nombrar y crear

- **Qué:** un campo por tipo elegido, con sugerencia, y «Crear grupo» o «Crear grupos».
- **Cuidado:** hoy crear un grupo no lleva clave de cliente. Si falla el segundo de tres, reintentar no puede duplicar el
  primero.
- **Terminado cuando:** una prueba corta la red a mitad, reintenta y acaba con los grupos justos.
- **Riesgo:** medio. Puede necesitar migración.

### Paso 4. Llegar a «Tus grupos» con la sugerencia de invitar

- **Qué:** al crear se entra en la lista. Cada grupo compartido sin nadie más sugiere invitar, y se puede cerrar.
- **No cambia:** quien llega con un enlace sigue yendo directo a su grupo, sin pasar por esta entrada.
- **Terminado cuando:** el recorrido de dos personas pasa en verde.
- **Riesgo:** medio. Invitar es lo que hace crecer la app: hay que comparar la invitación completada antes y después.

### Paso 5. Ordenar y renombrar

- **Qué:** arrastrar los grupos y cambiar el nombre desde la lista.
- **Regla propuesta:** manda el orden de la persona, y lo pendiente se marca sin mover la fila.
- **Terminado cuando:** el orden se conserva al cerrar la app y también se puede cambiar con lector de pantalla.
- **Riesgo:** bajo si se guarda en el dispositivo; con migración si se quiere igual en todos.

### Paso 6. Foto del grupo

- **Qué:** poner, cambiar y quitar la foto.
- **Cuidado:** en familias pueden ser fotos de menores. Solo la ven los miembros, se borra con el grupo y entra en la
  revisión de privacidad.
- **Terminado cuando:** alguien de fuera no puede abrirla, comprobado con una prueba.
- **Riesgo:** alto por privacidad. Migración y permisos.

### Paso 7. Finanzas personales

- **Qué:** un espacio de una sola persona, sin invitar, sin saldos y con estadísticas detalladas.
- **Cuidado:** tipo nuevo en la base de datos; los móviles con una versión anterior tienen que saber mostrarlo.
- **Choque por resolver:** las estadísticas son hoy de pago (`docs/MONETIZACION.md`), y el pase se cobra por grupo.
- **Terminado cuando:** los gastos personales no aparecen a nadie más ni suman en los saldos compartidos.
- **Riesgo:** alto. Es una función nueva, no un cambio de pantalla.

## Orden y fechas

| Tramo               | Pasos    | Por qué                                                    |
| ------------------- | -------- | ---------------------------------------------------------- |
| Primero             | 2, 3 y 4 | Son la entrada que verán las personas de la prueba cerrada |
| En paralelo         | 1        | Depende de los paneles, no del código                      |
| Después             | 5        | Mejora la lista sin bloquear la entrada                    |
| Con decisión previa | 6 y 7    | Tocan privacidad, base de datos y precio                   |

La prueba cerrada empieza el 05/01 y las funciones se congelan el 25/01. Los pasos 6 y 7 pueden no llegar a esa fecha; si
no llegan, «Finanzas personales» no se enseña en el paso 2, aunque sea una de las cuatro elegidas. No se muestra una opción que no funciona.

## Decide Sergio

1. **«Intro iPhone».** Propuesta: leerlo como mantener la película actual antes del saludo.
2. **Estadísticas de Finanzas personales:** gratis o de pago.
3. **Orden de los grupos:** solo en ese móvil o igual en todos.
4. **Dónde se ofrece conectar el banco.** Propuesta: después de crear el grupo, como sugerencia que se puede cerrar.

## Decidido por Sergio (27/12)

- **Opciones del paso 2:** Finanzas personales, Pareja, Piso y Coparentalidad, con «Más opciones» para viaje, familia,
  amigos y otro.
- **El banco entra en el lanzamiento.** Se deja montado y apagado hasta tener proveedor (rama `banco-infraestructura`).

## Fuera de este plan

La infraestructura del banco, resumen anual en vídeo y cualquier cambio de precios.
