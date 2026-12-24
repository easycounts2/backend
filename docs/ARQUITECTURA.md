# Arquitectura

## Decisiones

| Decisión          | Elegido                                 | Por qué                                                                                                                                          |
| ----------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| App               | Expo (React Native) + TypeScript        | Un solo código para iOS, Android y web; builds y envío a tiendas en la nube con EAS; actualizaciones sin pasar por la tienda para cambios de JS. |
| Navegación        | Expo Router                             | Rutas por archivos, enlaces profundos e invitaciones por enlace "gratis".                                                                        |
| Backend           | Supabase                                | Postgres con seguridad por fila, autenticación (email, Apple, Google), almacenamiento de tickets y funciones en servidor. Región UE.             |
| Dinero            | Céntimos enteros (`bigint`)             | Los decimales en coma flotante pierden céntimos. Un repartidor determinista reparte los céntimos sobrantes siempre igual.                        |
| Lógica de negocio | `src/domain`, sin dependencias de React | Se prueba sola, se puede reutilizar en el servidor y es auditable.                                                                               |
| Banco             | Agregador PSD2 vía Edge Functions       | EasyCounts no necesita licencia propia de AISP si usa un agregador regulado; las claves nunca están en el móvil.                                 |

## Capas

```
Pantallas (src/app)  →  features/*  →  domain (cálculo puro)
                           ↓
                      lib/supabase  →  Supabase (RLS)  →  Edge Functions  →  Agregador PSD2
```

- Las pantallas no calculan dinero: llaman a `domain`.
- La base de datos vuelve a validar todo (RLS y restricciones): nunca se confía solo en la app.
- Los saldos se calculan a partir de gastos y liquidaciones; no se guarda un "saldo" editable.

## Entornos

- `development`: Supabase local o proyecto de desarrollo.
- `preview`: builds internas (TestFlight / Play Internal).
- `production`: tiendas.

## Qué hay de la arquitectura objetivo, y qué no (24/12/2026)

| Principio | Cómo está resuelto a nuestra escala |
| --- | --- |
| Puerta de entrada única | PostgREST, con `private.antes_de_peticion` delante de todo: límites y sin caché. **No hay un servidor propio delante:** sería otra pieza que mantener y que puede fallar, y hoy solo aportaría la sesión en cookie. Se reconsidera con el banco |
| Monolito modular | Una base con funciones por dominio. La app no escribe en tablas |
| Archivos separados de sus datos | Almacén privado y direcciones firmadas de 10 minutos |
| Eventos asíncronos | `private.outbox`, en la misma transacción que el cambio |
| Caché | Ninguna compartida. Solo la copia del dispositivo, por cuenta |

## Dominios y sus contratos

La app solo llega a cada dominio por sus funciones. Dentro de la base, un dominio que necesita algo de otro usa una función de `private`.

| Dominio | Tablas | Funciones que lo cambian | Lo que ofrece a los demás |
| --- | --- | --- | --- |
| Identidad | `profiles`, `consent_events` | `registrar_consentimientos`, `cambiar_marketing`, `borrar_mi_cuenta` | `require_uid`, `is_anonymous` |
| Grupos | `groups`, `group_members`, `group_children`, `group_safety` | `crear_grupo`, `cambiar_rol`, `quitar_miembro`… | `is_group_member`, `can_write_group`, `my_role`, `borrar_grupo` |
| Invitaciones y mediación | `group_invitations`, `group_join_requests`, `mediator_*` | `crear_invitacion`, `unirse_*`, `decidir_entrada`, `proponer_mediador` | `alta_miembro` |
| Gastos y aprobaciones | `expenses`, `expense_*`, `approval_rules`, `recurring_expenses` | `guardar_gasto`, `decidir_gasto`, `disputar_gasto`… | `refresh_approvals`, `status_from_approvals` |
| Saldos y pagos | `settlements` | `registrar_`, `confirmar_`, `anular_liquidacion` | `group_balances` |
| Registro e informes | `ledger_chain`, `access_chain`, `audit_log`, `legal_reports`, `month_closings` | Solo disparadores, `generar_informe`, `cerrar_mes` | `ledger_check`, `access_check` |
| Avisos y encargos | `push_tokens`, `notification_prefs`, `private.outbox` | `guardar_avisos`, `bandeja_*` | `encolar`, `encolar_aviso` |
| Suscripciones | `group_entitlements`, `referral_*`, `billing_config` | `registrar_compra` (solo servidor) | `es_premium` |

Es un límite por convención: dentro de Postgres, una función sí podría leer otra tabla. Lo que sí comprueba una máquina es la frontera con la app (`permisos_cruzados_test.sql`, `privacidad_y_borrado_test.sql`).
