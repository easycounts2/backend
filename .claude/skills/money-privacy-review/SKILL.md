---
name: money-privacy-review
description: Revisar un cambio de easycounts que toque importes, repartos, saldos, pagos, aprobación, invitaciones, roles, reglas RLS o funciones SQL. Úsala antes de pedir que se fusione algo en supabase/, src/domain, src/features/expenses, settle, groups o bank.
---

# Revisar dinero y privacidad

**Entra:** un diff o una rama. **Sale:** hallazgos según `REVIEW.md`, cada uno reproducido o marcado como deducido, y la lista de lo mirado.

## Procedimiento

1. Lee el diff y, de cada función SQL tocada, su **versión final** (`grep -l nombre supabase/migrations/*` y la última gana): una migración antigua engaña.
2. Pasa las seis preguntas a cada función o pantalla tocada:

| | Pregunta | Cómo se ve |
| --- | --- | --- |
| Céntimos | ¿Todo reparto suma el total? ¿Quién se queda el céntimo que sobra? | 84,20 € entre 3; 0,01 € entre 2; 100 € entre 7 |
| Repetición | ¿Mismo envío dos veces, seguido y **a la vez**? | `for update` antes de leer lo que decide; clave de cliente |
| Lo visto | ¿Se acepta exactamente lo que se enseñó? | Editar entre ver y aceptar |
| A quién le toca | ¿Entran en el reparto observadores o quien ya salió? | Grupo de 3 con un observador |
| Otro camino | ¿Hay **otra función** que recalcule el mismo estado y se salte la decisión? | Responder, disputar, reguardar, cambiar de rol y volver atrás tras perder la respuesta |
| Quién | ¿Comprueba `private.is_group_member`, `can_write_group` o el rol, y no solo que haya sesión? | Persona de otro grupo, observador, invitado, quien salió, grupo archivado |
| Qué se enseña | ¿Devuelve un nombre, importe o id que esa persona no debería ver? ¿Lo dice un mensaje de error? | `returns table` y `raise exception` con datos |

3. **Reproduce** lo sospechoso: caso `.sql` en `supabase/tests`, o `.sh` con dos conexiones si es simultáneo (copia `aceptacion_concurrencia_test.sh`). `npm run db:test` lo descubre solo. Una sola conexión nunca enseña una carrera.
4. ¿Orden de despliegue? Migración aplicada con código viejo, y código nuevo sin migración.

## Checks

- [ ] `npm run db:test` en verde y la prueba nueva en rojo si se quita el arreglo.
- [ ] Toda función `security definer` nueva: `set search_path to ''`, permiso comprobado antes de leer, `revoke` a `anon` si no es pública.
- [ ] Tabla nueva: con RLS y dentro de `fase5_privacidad_test.sql` (la lee del catálogo; sin regla, falla).
- [ ] Saldos del grupo suman cero después de cada caso.

## Ejemplos

**Bueno:** «Bloquea. `20261222….sql:120`: se lee `status = 'approved'` sin `for update`. Dos altas a la vez con la misma preaprobación → 2 gastos aceptados. Reproducido con dos conexiones.»
**Malo:** «Convendría reforzar la seguridad de la función.» Ni dónde, ni caso, ni prueba.

## Errores conocidos

- 21/12: un admin podía meter en su grupo cualquier cuenta con un `insert` directo.
- 23/12: `guardar_gasto` no bloquea la preaprobación; `decidir_gasto` no sabe qué versión vio la persona. 354 pruebas en verde no lo veían: todas iban en una conexión.

- 23/12: una disputa la cerraban otras tres funciones; un pago se duplicaba al volver atrás. Lo encontró llamar a todo con los ids de otro (`permisos_cruzados_test.sql`).

**Actualízala** cuando una revisión deje pasar un fallo: la pregunta que lo habría encontrado, en la tabla.
