# Métricas instrumentadas


Regla: sin importes, conceptos ni datos personales. Catálogo cerrado en `src/lib/analytics/catalog.ts` (lo que no está ahí no se guarda); cada propiedad es de lista cerrada, sí/no o tramo de duración. Prueba que descarta importes, conceptos, emails e ids.

- **Permiso:** desactivadas por defecto. Casilla opcional al registrarse (email, Apple/Google) e interruptor en Ajustes. Retirarlo borra la cola y el identificador.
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
| 4.3 Película           | `intro_started`, `intro_completed`, `intro_skipped` (metraje o nativa, repetida, segundo del salto)                 | Empezar, Ajustes             |
| 4.3 Onboarding         | `onboarding_answered` (paso, respuesta, saltada), `onboarding_completed` (plantilla, todo saltado, tramo de tiempo) | Empezar                      |

## Grupos vivos

La medida principal (Sergio, 28/12/2026). Un grupo está **vivo** si en 28 días tiene 3 gastos o más y 2 personas con cuenta que han apuntado, decidido o pagado algo. Aceptar por silencio no cuenta como hacer algo.

`select private.grupos_vivos();` en el panel de Supabase devuelve solo recuentos: grupos vivos, personas en ellos, cuántos lo estaban 28 días antes y cuántos siguen, y cuántos grupos nuevos llegaron a 2 personas y 3 gastos en 7 días. No sale de los eventos, así que no depende del permiso de métricas ni guarda nada nuevo.

## Invitar y seguir

`select private.invitar_y_seguir();` en el panel de Supabase, también solo recuentos:

- **Personas por grupo:** cuántas se unen con cuenta en los 7 primeros días, sin contar a quien lo creó.
- **Siguen a los 30 días:** grupos en los que alguien apuntó, decidió o pagó algo entre el día 24 y el 30. Es más fácil de cumplir que estar «vivo»: dice si vuelven, no cuánto lo usan. Un grupo que solo se usa a primeros de mes puede no salir.

`expense_created` lleva además `from`: desde qué pantalla se empezó a apuntar (`group`, `home`, `search`, `activity`, `shortcut`).
