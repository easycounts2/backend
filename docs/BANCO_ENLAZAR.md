# Enlazar el banco real

27/12/2026. Está montado todo menos el proveedor: permiso, ida y vuelta, lectura, renovación, desconexión y pantallas.
**Apagado, sin migrar y sin desplegar.**

## Cómo funciona

1. La app pregunta `banco_disponible()`. Si es falso, «Movimientos» no sale entre las pestañas, salvo que quede un banco conectado que desconectar.
2. La persona elige su banco y va a la web de este. easycounts no ve sus claves.
3. El banco vuelve a la función `banco`, que devuelve a la persona a la app.
4. La app, con su sesión, canjea el permiso. Es de un solo uso y solo le vale a quien empezó.
5. Se eligen las cuentas una a una. Los movimientos llegan a la bandeja privada y no se guardan en el servidor.

| Pieza                          | Dónde                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------ |
| Tablas, interruptor y permisos | `supabase/migrations/20261228170000_banco_infraestructura.sql`                 |
| Reglas, cifrado e importes     | `supabase/functions/banco/nucleo.ts`                                           |
| Proveedores                    | `supabase/functions/banco/proveedores/`                                        |
| App                            | `src/features/bank/live.ts`, `movimientos/banco.tsx`, `movimientos/vuelta.tsx` |

## El día que confirmen el acceso

| #   | Qué                                                                                                                                                      | Quién                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| 1   | Decir a Claude qué proveedor es y dar el enlace a su documentación                                                                                       | Sergio                    |
| 2   | Registrar en el proveedor la dirección de vuelta: `https://<proyecto>.supabase.co/functions/v1/banco`                                                    | Sergio                    |
| 3   | Escribir `proveedores/<nombre>.ts` y añadirlo a `proveedores/index.ts`. Cinco funciones: `bancos`, `empezar`, `terminar`, `movimientos` y `revocar`      | Claude                    |
| 4   | Poner los secretos en Supabase: los del proveedor, `BANCO_WEB_URL` y `BANCO_CLAVE` (`openssl rand -base64 32`; copia en el gestor de contraseñas)        | Sergio                    |
| 5   | Aplicar la migración, si no lo está, y desplegar: `npx supabase functions deploy banco --no-verify-jwt`                                                  | Sergio da el OK           |
| 6   | Probar con las cuentas de Sergio y Jorge en otro proyecto de Supabase, nunca con el de producción encendido                                              | Los dos                   |
| 7   | Política de privacidad, evaluación de impacto y fichas de las tiendas con el banco dentro                                                                | Jorge, con un profesional |
| 8   | Encender: `update private.bank_settings set provider = '<nombre>', enabled = true;`                                                                      | Sergio                    |
| 9   | Si entra en el pase o se pregunta al empezar: `BANK_READY` en `src/features/bank/available.ts` y publicar. La pestaña no lo necesita: sale con el paso 8 | Sergio y Jorge deciden    |

**No es solo enlazar.** El paso 3 es código y pruebas, y el 7 no depende del código. `docs/TIENDAS.md` dice hoy que la
app no se conecta a tu banco: hay que cambiarlo antes de encender, igual que las condiciones de `src/i18n/es.ts` («hoy no se conecta a ninguna cuenta bancaria»). Google puede además pedir cuenta de organización.

### Lo que tiene que cumplir el proveedor

- El mismo movimiento lleva siempre el mismo `id`, también tras renovar el permiso, y distinto en cada cuenta. Si no, un gasto se
  apuntaría dos veces. Dos titulares de una cuenta común sí pueden compartir cada uno el mismo cargo: lo frena que el otro
  tenga que aceptarlo.
- Retirar un permiso que el banco ya había retirado cuenta como hecho.
- Solo movimientos contabilizados: los pendientes cambian de importe y de id.
- Los importes entran como texto por `aCentimos`. Lo que no se entiende es un fallo, no un cero.
- Al volver trae `state` y `code`. Si usa otros nombres, se traducen en `volver`.
- De la cuenta salen solo los 4 últimos dígitos.

## Lo que cuesta, y cómo se frena

Migración `20261228152000_banco_pase_y_tope`. Se aplica después de la de infraestructura y antes de desplegar la función.

- **Solo con pase o prueba.** Vale el de cualquiera de los grupos de la persona. Con el cobro apagado no se exige.
- **1 lectura en 7 días por persona** (`weekly_reads`), lo más prudente mientras no haya presupuesto del proveedor, más el tope de 40 al día, que cuenta también las fallidas.
- Una lectura consulta todas las cuentas elegidas. Si el proveedor cobra por cuenta, el coste se multiplica.
- Desconectar y reconectar no regala lecturas. Si el banco falla, la lectura se devuelve.

**Por decidir antes de encender.** Los movimientos no se guardan: al cerrar la app hay que volver a leer. Con 1 a la
semana, quien la cierre y la vuelva a abrir se queda sin ver los suyos. O se sube el tope (y el coste), o los movimientos se guardan en el móvil
(y cambia lo que dice la privacidad), o se avisa y se lee solo al pulsar «Sincronizar».

## Probarlo sin proveedor

`node scripts/e2e/banco.cjs`, dentro de `scripts/check.sh --lentos`, recorre todo con un banco simulado. En un proyecto
de pruebas: secreto `BANCO_SIMULADO=si` y `provider = 'simulado'`. **Nunca en producción:** enseña datos inventados como
si fueran de verdad.

## Si algo va mal

- **Apagar, en segundos:** `update private.bank_settings set enabled = false;`. Nadie conecta ni lee; todos pueden desconectar.
- **Se pierde `BANCO_CLAVE`:** los permisos no se pueden abrir. Cada persona ve que tiene que renovar. Si desconecta, la app
  borra el permiso y le dice que lo compruebe en la web de su banco.
- **Se filtra `BANCO_CLAVE`:** apagar, retirar todos los permisos desde el panel del proveedor, borrar las filas y cambiarla.
- **Alguien borra su cuenta y el proveedor no contesta en 5 segundos:** la cuenta se borra igual y con ella la única
  referencia al permiso. Nadie puede usarlo, pero sigue vivo en el proveedor hasta que caduca. Por decidir antes de encender.
- **El pase o el tope molestan:** `update private.bank_settings set needs_pass = false;` o `set weekly_reads = 3;`. Al momento.
- **Marcha atrás completa**, sin permisos en vigor: retirar la función, quitar las funciones `public.banco_*` y las tablas
  `private.bank_settings`, `bank_pending`, `bank_connections` y `bank_reads`. No toca gastos ni grupos.
- **Cambiar de proveedor:** cada persona vuelve a conectar. El archivo del antiguo se queda hasta que no haya permisos suyos.

## Sin comprobar

- La función desplegada en Supabase: aquí se ha ejecutado su código, no el servidor de funciones (`index.ts`).
- iPhone y Android reales: la vuelta desde la web del banco a la app.
- Un proveedor de verdad.
