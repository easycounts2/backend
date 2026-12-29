# easycounts

App de gastos compartidos (Expo: iOS, Android y web; Supabase detrás) para pisos, parejas, viajes, familias y
coparentalidad. La usan personas que a veces no se fían unas de otras: un céntimo mal o un dato de más rompe el producto.
Lanzamiento: 30/01/2027. Solo castellano de España en la app, los documentos y los mensajes; `en.ts` traduce a `es.ts`.

## Invariantes

- **Céntimos enteros, calculados en `src/domain` y vueltos a validar en el servidor.** Una pantalla que calcula acaba enseñando un número distinto del que se cobra.
- **Toda escritura va por funciones SQL que comprueban permisos.** Las tablas son de solo lectura para la app; si no, el control de acceso dependería del móvil.
- **Un gasto no cuenta hasta que lo aceptan las personas implicadas.** Es la promesa del producto. Un gesto nunca acepta ni paga: abre el paso siguiente.
- **Cada escritura que mueve dinero lleva clave de cliente.** La red falla y la gente toca dos veces.
- **Los movimientos del banco no salen del dispositivo hasta que su dueño los comparte.** Banco real: fuera del lanzamiento.
- **Nada de datos reales en el repo** (es público), en pruebas ni en capturas: ni nombres de hijos, ni importes, ni correos.

## Comprobar

| Cuándo | Orden |
| --- | --- |
| Siempre, antes de dar algo por hecho | `npm run check` (entre 45 s y 1,5 min; el fin de turno y el CI usan el mismo guion) |
| Flujos, invitación, dinero en pantalla | `scripts/check.sh --lentos` (dos personas en navegador, unos 4 min) |
| Solo base de datos | `npm run db:test` |

Un cambio de comportamiento empieza por su prueba, en rojo. «VERDE PARCIAL» no es verde, y «lo rápido» no incluye los flujos. Lo ejecutado se anota en `QA.md`.

## Límites

Los aprueba Sergio, cada vez, aunque algo parecido se aprobara antes: fusionar (**`main` despliega la web a producción**),
migrar Supabase, tiendas, EAS de producción, gastos, envíos y borrados. Las reglas y hooks de `.claude/` lo bloquean;
si uno te para, no lo rodees: explica qué necesitas.
También decide él, con Jorge, titular de cuentas, precios, nombre y qué público va primero. Una propuesta tuya no es una decisión.

## Lo que no se deduce del código

- Migración nueva por cada cambio de base de datos, con su prueba. Primero se aplica en Supabase y después se fusiona el código que la usa: al revés, producción se rompe. Los parámetros nuevos llevan valor por defecto, porque hay móviles con la versión anterior.
- Expo SDK 58: consulta `https://docs.expo.dev/versions/v58.0.0/` antes de usar una API; cambian en cada versión. Paquetes con `npx expo install`.
- Colores y letra solo desde `src/theme`; textos solo desde `src/i18n`.
- `ios/` y `android/` se generan: se configuran en `app.json`.

## Dónde mirar

`PROGRESS.md` estado y siguiente paso · `DECISIONS.md` qué se decidió y quién · `REVIEW.md` qué es fallar · `TASTE.md` gusto con
ejemplos · `DISENO.md` sistema visual completo · `docs/REGLAS_PRODUCTO.md` reglas de
producto, se aplican siempre · `QA.md` evidencia · `docs/TRABAJO.md` brief y cierre de tareas.

**Cómo leerlos:** cada línea leída se vuelve a pagar en todos los pasos siguientes. Busca primero (`grep -n`) y lee solo el apartado; ninguno
de estos archivos se lee entero salvo `PROGRESS.md`. Lo antiguo está en `docs/historial/`. Al cerrar, `QA.md` lleva una fila breve.
