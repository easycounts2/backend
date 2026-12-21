# PROGRESS · EasyCounts

Seguimiento del «prompt maestro» del 21/12/2026. Se actualiza al cerrar cada fase.
Plan general y fechas: [docs/PLAN.md](docs/PLAN.md). Auditoría: [docs/AUDITORIA.md](docs/AUDITORIA.md).

## Estado por fase del prompt maestro

| # | Fase | Estado | Dónde |
|---|------|--------|-------|
| 1 | Auditoría | Hecha (21/12) | `docs/AUDITORIA.md`, PR 5 |
| 2 | Base (cuentas, grupos, invitaciones, roles) | Hecha y aplicada en Supabase (21/12) | PR 1–5 |
| 3 | Núcleo de gastos | Hecha y aplicada en Supabase (21/12) | PR 6 |
| 4 | Saldos, aprobación, liquidación y exportar | Hecha y aplicada (exportar CSV/PDF incluido) | PR 6 |
| 5 | Pulir cada apartado | En curso: Actividad y textos legales hechos | PR 6 |
| 6 | Bucle visual | Pendiente | |
| 7 | Capa dinámica y viralidad sana | Pendiente | |
| 8 | Pruebas, rendimiento, accesibilidad y seguridad | Parcial: pruebas SQL y de dominio en CI | |

## Fase 3 y 4 · checklist

- [x] Gasto con importe, concepto, categoría (12, con icono propio), fecha, quién pagó y nota.
- [x] Reparto a partes iguales, por porcentaje, por importe fijo y por partes, recalculado en cada pulsación.
- [x] El reparto nunca pierde céntimos (mayor resto en la app; el servidor rechaza lo que no cuadra al céntimo).
- [x] Reparto entre las personas elegidas, no «tú contra el resto».
- [x] Porcentaje acordado por grupo (p. ej. 60/40 en coparentalidad) que rellena el modo porcentaje.
- [x] Un gasto compartido no cuenta hasta que lo aceptan las demás personas con cuenta.
- [x] Aceptación automática solo como ajuste explícito del grupo.
- [x] Rechazar exige motivo (mínimo 3 caracteres) y se enseña a quien lo apuntó.
- [x] Editar vuelve a dejarlo pendiente (versión +1); borrar es lógico, con motivo, y queda en el historial.
- [x] Preaprobación antes de un gasto (flujo aparte): pedir, aprobar o rechazar con motivo, cancelar.
      Un gasto dentro de lo preaprobado cuenta al momento; si lo supera, hay que aceptarlo.
- [x] Saldos calculados en el servidor solo con gastos aceptados y pagos no anulados.
- [x] Pagos sugeridos para quedar a cero (mínimo número de pagos).
- [x] Registrar pago: método (Bizum, transferencia, efectivo, tarjeta, otro), fecha, nota, paso de confirmación
      y «Deshacer». Nunca más de lo que se debe (bloqueo en servidor).
- [x] Anular un pago (no se borra): la deuda vuelve y queda en el historial.
- [x] Exportar CSV (Excel, punto y coma, sin fórmulas inyectables) y PDF (informe con saldos, pagos sugeridos,
      gastos y pagos) desde «Saldos». También para observadores (gestoría, abogado).
- [ ] Recibos (foto del tique): el campo existe; falta subirla a Storage.
- [ ] Varios pagadores en un mismo gasto: el servidor lo admite; la pantalla solo deja elegir uno.
- [ ] Gastos en otra divisa: el servidor guarda divisa y cambio; la pantalla usa la del grupo.

## Criterios de salida (comprobados)

| Criterio | Prueba |
|----------|--------|
| 84,20 € entre 3 suma exactamente 84,20 € (28,07 + 28,07 + 28,06) | `supabase/tests/fase3_gastos_test.sql`, `src/features/expenses/__tests__/draft.test.ts` |
| 90 € pagados por la otra persona, 50/50 → 45 € de deuda solo tras aceptarlo | `fase3_gastos_test.sql` |
| Liquidar un saldo de 26,75 € registra exactamente 26,75 € (y rechaza 53,50 € o 1 céntimo de más) | `fase3_gastos_test.sql`, `src/features/expenses/__tests__/rules.test.ts` |

## Fallos conocidos de la demo (sharequal.ample.run) y su estado en la app Expo

| Fallo | Estado |
|-------|--------|
| La liquidación se registraba por el doble | Corregido: el servidor rechaza pagos mayores que la deuda; probado |
| Reparto por % e importe fijo no funcionaban | Corregido: los dos modos funcionan y avisan de lo que falta o sobra |
| Reparto de 3 tratado como «tú contra el resto» | Corregido: cada persona tiene su parte |
| Compartir con un gesto sin confirmar ni deshacer | No hay gestos: todo pago pasa por «Revisar», confirmación y «Deshacer» |
| Rechazar un gasto sin pedir motivo | Corregido: el motivo es obligatorio (app y servidor) |
| Textos de privacidad que no se ajustan a la realidad | Corregido: ya no prometen conexión bancaria; mencionan observadores, historial, Supabase/Vercel y exportar. Siguen siendo provisionales: hace falta revisión legal antes del lanzamiento |
| Iconos pobres | Iconos de categoría propios con el trazo de la marca; revisión completa en la fase 6 |
| Accesibilidad | Roles, etiquetas y avisos «live» en las pantallas nuevas; auditoría completa en la fase 8 |

## Decisiones

- **Expo (iOS, Android y web)** en vez de solo PWA, para publicar en App Store y Play Store (decisión de Sergio, 21/12).
- `groups.requires_approval` pasa a significar «los extraordinarios necesitan preaprobación». La aceptación de cada
  gasto es la regla por defecto y se desactiva con `groups.auto_accept`.
- Solo aprueban las personas implicadas en el gasto (pagan o les toca algo) que tienen cuenta y no son observadoras.
  Un miembro sin cuenta (p. ej. un hijo) no bloquea.
- Una preaprobación la decide una sola persona distinta de quien la pide (pensado para dos progenitores).
- Pagos: el máximo es lo que debe quien paga y lo que le deben a quien cobra (el menor de los dos).
- Toda escritura de gastos, pagos y aprobaciones va por funciones del servidor; las tablas son de solo lectura para la app.
- Sin banco real ni dinero real: la conexión bancaria queda como capa de datos intercambiable (fase posterior).

## Bloqueos (necesitan a Sergio)

1. Enlaces universales: Team ID de Apple y huella SHA-256 de Android (pendiente de la fase 2).
2. Proveedores de inicio de sesión (Google y Apple) y emails en castellano (pendiente de la fase 1).

## Ideas futuras (fuera de alcance del prompt)

Chat, calendario de custodia, asesoría legal, mediación, tarjetas, préstamos y monetización.

## Registro

- **21/12 · Fase 2 cerrada.** Migración aplicada desde el editor SQL y registrada en el historial; tipos regenerados.
- **21/12 · Fase 3 (y parte de la 4).** Gastos con aprobación, saldos, pagos con deshacer y preaprobaciones.
  92 pruebas de la app y 4 ficheros de pruebas SQL en verde. Falta aplicar la migración.
- **21/12 · Exportar.** CSV y PDF desde la pantalla de saldos (web: descarga/imprimir; móvil: compartir).
- **21/12 · Migración de la fase 3 aplicada** desde el editor SQL (OK de Sergio) y registrada en el historial.
  Asesores de Supabase: solo avisos esperados (funciones de la API e índices aún sin uso).
- **21/12 · Fase 5 (en curso).** Pestaña Actividad con lo que te toca decidir; textos de bienvenida, condiciones,
  privacidad y Movimientos ajustados a lo que la app hace hoy (versión de consentimiento 2026-12-21).
