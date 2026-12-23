# Seguridad y privacidad

Este archivo es del arranque (21/12). Lo vigente: [RIESGOS.md](RIESGOS.md), [DATOS.md](DATOS.md) y [OPERACION.md](OPERACION.md).

## Lo que ya está en la fase 0

- **RLS en todas las tablas.** Una persona solo ve los grupos de los que es miembro. Probado en `supabase/tests/rls_test.sql` (extraño, miembro, observador).
- **Rol observador.** Abogado, mediador o juzgado: lo ve todo dentro del grupo, no puede crear ni editar.
- **Auditoría inalterable.** Cada alta, cambio o borrado de gastos y liquidaciones queda en `audit_log`. Nadie puede editarla ni borrarla desde la app.
- **Sin borrados físicos de gastos.** Se marcan con `deleted_at`, para que haya rastro.
- **Sesión en Keychain (iOS) / Keystore (Android)** mediante `expo-secure-store`, nunca en texto plano.
- **Invitaciones con token de un solo sentido:** en la base solo se guarda el hash, con caducidad, número máximo de usos y revocación.
- **Funciones `security definer` con `search_path` vacío**, para evitar secuestro de funciones.
- **Sin secretos en la app.** Solo la URL y la clave pública de Supabase; las claves de servicio y del agregador van en el servidor.

## Pendiente por fase

- Fase 1: bloqueo biométrico, contraseñas de 10+ caracteres, verificación de email, borrar cuenta.
- Fase 4: consentimiento PSD2 explícito y renovación cada 180 días; tokens bancarios cifrados en servidor.
- Fase 5: informe PDF con hash SHA-256 para que no se pueda alterar sin que se note.
- Antes del lanzamiento: revisión OWASP MASVS básica, política de privacidad y registro de actividades de tratamiento (RGPD).
