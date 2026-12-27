# Mapa de datos

Qué dato hay, dónde, quién lo ve, cuánto dura y quién lo trata. Se actualiza con cada migración. Estado a 24/12/2026 con la rama `infra-confianza`; lo marcado con ⏳ depende de aplicar sus migraciones.

## El viaje de un gasto

```
Móvil de Ana ──(TLS)──► Supabase, Irlanda ─────────────────────────────► Móvil de Bruno
  borrador local          1. PostgREST comprueba la sesión                lee con SU sesión:
  clave de cliente        2. antes_de_peticion: límites, no-store         la base filtra por fila
                          3. guardar_gasto: permiso, reparto, clave
                          4. misma transacción: gasto + historial +
                             eslabón + encargo de aviso ⏳
                          5. al cerrar, la base exige que cuadre ⏳
                                   │
                          bandeja ─┴─► aviso sin nombre, concepto ni importe ⏳ (trabajador sin desplegar)
```

La foto del recibo va aparte: se limpia de ubicación en el móvil, sube a un almacén privado y se abre con una dirección firmada de 10 minutos, tras comprobar que quien la pide está en el grupo. **Una dirección ya entregada sigue valiendo hasta que caduca**, aunque la persona salga del grupo.

## Inventario

| Dato | Dónde | Quién lo ve | Cuánto dura |
| --- | --- | --- | --- |
| Correo, contraseña (cifrada con hash), sesiones | `auth.*` | Nadie por la API | Hasta borrar la cuenta |
| Que ha dicho tener 18 años o más, y cuándo (nunca la fecha de nacimiento) ⏳ | `profiles`, `consent_events` | Solo su dueño | Hasta borrar la cuenta |
| Qué reglas para contar sin preguntar aceptó cada persona, y cuándo ⏳ | `group_agreements` (`rules`), `private.access_chain` | Las personas del grupo | Con el grupo. Al retirarlo se borra de la primera; en el registro encadenado queda, sin nombre |
| Prueba de aceptación: qué, qué versión y cuándo, con la huella del correo ⏳ | `private.consent_proofs` | Nadie por la API; se busca con `private.buscar_prueba` | 3 años desde que se borra la cuenta (plazo propuesto, pendiente del abogado). De invitados sin correo, nada |
| Nombre, foto, idioma, moneda, consentimientos | `profiles`, `consent_events`, `avatars` | Solo su dueño ⏳. En los grupos se ve el nombre de la ficha | Hasta borrar la cuenta |
| Grupos, fichas, gastos, repartos, pagos, decisiones, mensajes | `groups`, `group_members`, `expenses`, `settlements`… | El grupo, observadores incluidos | Mientras quede alguien con cuenta; 90 días después de irse la última persona ⏳ |
| Nombre o apodo de hijos | `group_children` | El grupo | Lo que dure el grupo |
| Recibos | `receipts` (privado) | El grupo, y quien lo subió aunque se vaya ⏳ | Hasta que lo borre quien lo subió ⏳, o lo que dure el grupo |
| Denuncias: motivo, texto, correo si se da y copia de lo denunciado ⏳ | `private.reports`, `private.report_decisions` | Nadie por la API; quien las atiende, en el panel. La respuesta, quien tenga la referencia | Un año desde la respuesta. Sin responder, hasta que se responda |
| Contenido retirado y cuentas bloqueadas ⏳ | `private.withdrawn`, `private.blocked_accounts` | Nadie por la API | Hasta que se deshaga, o lo que dure la cuenta |
| Recibos cuyo borrado se ha pedido: solo la ruta ⏳ | `private.receipt_removals` | Nadie por la API | Hasta la noche siguiente a borrarse el archivo |
| Historial | `audit_log`, `ledger_chain`, `access_chain` ⏳ | El grupo | Lo que dure el grupo. Sin nombres ⏳ |
| Informes y cierres de mes | `legal_reports`, `month_closings` | El grupo | Lo que dure el grupo. **Conservan nombres**: son la prueba de cómo estaba ese día |
| Enlaces de invitación y de mediación | Solo su huella SHA-256 | Quien administra / el grupo | Invitaciones, 90 días tras caducar |
| Identificador del móvil para avisos | `push_tokens` | Nadie por la API | Hasta cerrar sesión, borrar la cuenta o que deje de existir |
| Encargos pendientes | `private.outbox` ⏳ | Nadie por la API | Se vacían al hacerse; la fila, 7 días |
| Contador de peticiones | `private.request_usage` | Nadie por la API | 1 día. Huella con una sal que cambia a diario; nunca la IP |
| Métricas de uso | `product_events` | Nadie por la API | 13 meses. Solo con permiso, sin cuenta ni importes |
| Movimientos del banco | **En ningún sitio.** Demo: se generan en el dispositivo. Real (apagado): pasan por la función `banco` sin guardarse y viven en la memoria de la app | Su dueño | Hasta cerrar la app |
| Permiso del banco real (apagado), con nombre y 4 últimos de cada cuenta | `private.bank_connections`, cifrado con una clave que no está en la base. La app no lee la tabla | Su dueño | Hasta desconectar, borrar la cuenta o volver a conectar. Al caducar deja de servir |
| Copia para leer sin conexión, reglas, Bizum/IBAN | **Solo en el dispositivo** | Quien lo desbloquee | Hasta cerrar sesión o borrar la cuenta |

## Quién trata los datos

| Encargado | Qué | Dónde | Falta |
| --- | --- | --- | --- |
| Supabase | Base, cuentas, archivos | Irlanda (`eu-west-1`) | Firmar su contrato de encargado (DPA) |
| Vercel | Sirve la web; ve IP y dirección de la página | Red mundial | DPA |
| Cloudflare Turnstile | CAPTCHA del registro, si se activa | Red mundial | DPA |
| Expo, y a través suyo Apple y Google | Avisos: un código de móvil y una frase genérica | EE. UU. | DPA. **Sin activar** |
| RevenueCat, Stripe | Cobros | EE. UU. / UE | **Sin activar** |

Frankfurter (tipos de cambio) recibe dos monedas y una fecha: ningún dato personal, aparte de la IP que ve cualquier web.

## Derechos

| Derecho | Cómo | Probado |
| --- | --- | --- |
| Acceso y portabilidad | Perfil › «Descargar mis datos»; grupo: CSV, PDF e informe con todas las versiones | `myData.test.ts`, `dinero.cjs`, `registro_encadenado_test.sql` |
| Supresión | Perfil › «Borrar mi cuenta» | `privacidad_y_borrado_test.sql`: busca el nombre y el id en **todas** las tablas. Los archivos los borra el trabajador, sin desplegar |
| Retirar permisos | Métricas y novedades en Perfil; enlaces en el grupo; sesiones, una o todas | `fase1_cuentas_test.sql`, `seguridad.cjs` |
| Desconectar el banco | Movimientos › desconectar | Con el banco real se retira primero en el proveedor; si no lo confirma, no se dice que está hecho |
