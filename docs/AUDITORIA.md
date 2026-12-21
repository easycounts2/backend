# Auditoría de EasyCounts · 21 de diciembre de 2026

Revisión del código (repo `easycounts2/backend`, `main` en `5e2c4d5`), de la base de datos en Supabase
(proyecto `gwxtdtyazpecindvdmvs`, avisos de seguridad y rendimiento del propio Supabase) y del plan por fases.

## Veredicto

La base es buena y va por delante del calendario: fases 0 y 1 terminadas y la web publicada en Vercel
una semana antes de lo previsto (la fase 2 estaba planificada del 28 de diciembre al 3 de enero).
El enfoque coincide con lo que recomendaría: Expo para iOS/Android/web con un solo código, Supabase en la UE
con seguridad por fila, dinero en céntimos y lógica de cálculo separada y probada.

La auditoría encontró **2 fallos reales** que habrían aparecido en cuanto alguien usara grupos, y varios
puntos de endurecimiento. Todos están corregidos en el PR de la fase 2. Los riesgos más serios para el
30 de enero **no son de código**: banco (agregador PSD2), cuenta de Apple Developer, revisión de tiendas y marca.

## Hallazgos y estado

| #   | Gravedad | Hallazgo                                                                                                                                                            | Estado                                                                                                                     |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| A1  | Alta     | Crear un grupo desde la app fallaba: `insert … returning` choca con RLS porque el owner se añade en un trigger posterior. Comprobado en Postgres.                   | Corregido: `crear_grupo()` en el servidor.                                                                                 |
| A2  | Alta     | Un admin podía meter en su grupo **cualquier cuenta** sin su permiso (insert directo en `group_members`) y, con ello, ver su nombre y foto. Comprobado en Postgres. | Corregido: los miembros solo cambian con funciones que lo comprueban todo; insert/update directos cerrados.                |
| A3  | Media    | Borrar la cuenta del owner dejaba el grupo sin nadie que lo administrara, y su miembro "Cuenta borrada" se podía reclamar.                                          | Corregido: el grupo pasa a otra persona (admins primero) o se archiva; el miembro queda dado de baja.                      |
| A4  | Media    | Pagadores, repartos y liquidaciones podían apuntar a miembros de **otro** grupo.                                                                                    | Corregido: trigger de integridad.                                                                                          |
| A5  | Media    | Un grupo archivado seguía admitiendo gastos.                                                                                                                        | Corregido: archivado = solo lectura y enlaces anulados.                                                                    |
| A6  | Media    | Un admin podía ascenderse o echar al owner (política "for all").                                                                                                    | Corregido: jerarquía owner > admin > miembro > observador en `cambiar_rol` y `quitar_miembro`.                             |
| A7  | Baja     | La divisa de un grupo se podía cambiar con gastos ya apuntados (descuadra saldos).                                                                                  | Corregido: bloqueado en la base de datos.                                                                                  |
| A8  | Baja     | 11 claves ajenas sin índice y 20 avisos de políticas duplicadas (Supabase, rendimiento).                                                                            | Corregido: índices y una política por acción.                                                                              |
| A9  | Info     | Supabase avisa de que hay funciones `security definer` que una persona con sesión puede llamar.                                                                     | Aceptado: es intencionado (son la API: crear grupo, unirse, consentimientos…). Cada una comprueba permisos y está probada. |

## Pendiente (no bloquea la fase 2)

| #   | Qué                                                                                                                                                                                              | Cuándo                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| B1  | Tipos de la base de datos (`database.types.ts`) siguen genéricos. Se regeneran desde Supabase al subir la migración.                                                                             | Al aplicar la fase 2           |
| B2  | Enlaces universales: que `https://…/unirse/…` abra **la app** directamente. Necesita el Team ID de Apple y la huella SHA-256 del certificado de Android. Hoy abre la web, que ya permite unirse. | Con la cuenta de Apple         |
| B3  | Caché de datos y modo sin conexión (TanStack Query). Importa cuando haya gastos: apuntar un gasto sin cobertura.                                                                                 | Fase 3                         |
| B4  | Configurar EAS (`eas.json` + `expo-dev-client`) para builds de desarrollo. Sin esto no se prueban Face ID, Apple ni la foto en un móvil real.                                                    | Ya, en cuanto haya cuenta Expo |
| B5  | Avisos de errores en producción (Sentry u otro).                                                                                                                                                 | Antes de la beta (fase 5)      |
| B6  | Pruebas de extremo a extremo en móvil (Maestro).                                                                                                                                                 | Fase 6                         |
| B7  | Pendientes de la fase 1 fuera del código: Google/Apple en Supabase, emails en castellano, SMTP propio, contraseña mínima de 10.                                                                  | Antes de la beta               |

## Riesgos para el 30 de enero

1. **Banco (alto).** El agregador PSD2 tiene que verificar la empresa (KYB) y eso suele tardar semanas.
   Recomendación: decidir agregador el 7 de enero como está previsto, construir sobre su sandbox y lanzar
   con importación manual si la verificación no llega. El banco no debe bloquear el lanzamiento.
2. **Apple Developer (alto).** Sin cuenta no hay Sign in with Apple, ni TestFlight, ni envío a revisión.
   Si se da de alta como empresa necesita número D-U-N-S, que puede tardar días. Conviene darla de alta ya.
3. **Revisión de tiendas (medio).** Hay que enviar antes del 24 de enero; Apple puede rechazar a la primera.
4. **Marca (medio).** EasyCounts sigue sin comprobar en OEPM/EUIPO y existen apps "EasyCount".
5. **Alcance (medio).** Fases 3 a 6 en 4 semanas es ajustado. Si aprieta, el informe PDF firmado y las
   reglas automáticas del banco pueden salir justo después del lanzamiento sin afectar a lo esencial.

## Cómo recomiendo continuar

1. Revisar y fusionar la fase 2 y subir su migración a Supabase.
2. **Fase 3 (gastos y saldos)** a continuación: es el corazón del producto y el criterio de "hecho"
   (cuadrar céntimo a céntimo con Tricount) es el mejor test de que la app sirve.
3. Fase 4 (banco) en paralelo solo en sandbox, sin depender del KYB.
4. Fase 5 recortada a lo imprescindible para la beta: avisos push, exportar CSV, textos legales.
5. Fase 6 con margen: beta cerrada desde el 19 de enero y envío a tiendas antes del 24.

## Plan de auditoría continua

- **En cada PR:** `npm run check`, pruebas de base de datos (`npm run db:test`) y CI en verde.
- **Tras cada migración en Supabase:** revisar los avisos de seguridad y rendimiento del proyecto.
- **Antes de la beta:** prueba manual de permisos con dos cuentas reales (que nadie vea grupos ajenos),
  accesibilidad con VoiceOver y TalkBack, y rendimiento con un grupo de 500 gastos.
- **Antes del lanzamiento:** textos legales definitivos, contrato de encargado de tratamiento (DPA) con
  Supabase y registro de actividades de tratamiento (RGPD).
