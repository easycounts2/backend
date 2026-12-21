# Plan de desarrollo por fases

Sigue el calendario compartido "EasyCounts · Calendario de plazos · Jorge y Sergio". Lanzamiento público: **30 de enero de 2027**.
Cada fase termina en un pull request revisable con pruebas en verde.

## Fase 0 · Cimientos (21–23 dic) ✅

- [x] App Expo + TypeScript estricto + Expo Router, iOS/Android/web.
- [x] Sistema de diseño con la marca: Pino, Alba, Tinta, Tiza; tipografía Onest; modo claro y oscuro.
- [x] Componentes base accesibles: zonas táctiles ≥ 44 pt, etiquetas para lector de pantalla, texto escalable.
- [x] Núcleo de cálculo en céntimos enteros: repartos (iguales, porcentaje, partes, exactos), saldos, simplificar deudas, divisas. 38 pruebas, incluida una de 2.000 repartos aleatorios.
- [x] Esquema Supabase: perfiles, grupos, miembros con roles (incluido observador), invitaciones, gastos, pagos, repartos, liquidaciones y auditoría inalterable. RLS en todas las tablas y pruebas de seguridad.
- [x] Sesión guardada en Keychain/Keystore.
- [x] CI en GitHub Actions: tipos, lint, pruebas de app, migraciones y RLS.
- [x] Crear el proyecto de Supabase "EasyCounts" (UE, Irlanda) y conectar la app (PR #2).

## Fase 1 · Entrada y registro (23–28 dic) ✅

- [x] Bienvenida en 3 pasos (qué es, banco de solo lectura, privacidad).
- [x] Registro e inicio de sesión con email + contraseña (mín. 10, letras y números) y verificación por email.
- [x] Iniciar sesión con Apple (botón nativo en iPhone) y Google. _Código listo; falta activarlos en Supabase (ver abajo)._
- [x] Recuperar contraseña con enlace profundo `easycounts://auth/callback`.
- [x] Perfil: nombre, foto (bucket privado `avatars`), divisa por defecto.
- [x] Bloqueo con Face ID / huella / código del móvil al abrir y al volver tras 30 s.
- [x] Consentimientos RGPD con fecha y versión (`consent_events`), marketing opcional y revocable.
- [x] Borrar cuenta desde la app: borra perfil, foto y acceso; los gastos se quedan en el grupo sin datos personales.
- [x] Funciones internas fuera de la API (esquema `private`).
- **Hecho cuando:** una persona nueva se registra, verifica el email, cierra la app y al volver entra con Face ID.

### Pendiente para activar del todo la fase 1 (fuera del código)

1. **URLs de redirección** (Supabase > Authentication > URL Configuration): Site URL `easycounts://` y añadir
   `easycounts://auth/callback`, `easycounts://auth/callback?**`, `exp://**` y `http://localhost:8081/**`.
   O desde tu ordenador: `npx supabase link --project-ref gwxtdtyazpecindvdmvs` y `npx supabase config push`.
2. **Contraseña mínima de 10** (Authentication > Providers > Email) para que coincida con la app.
3. **Google:** crear un cliente OAuth "Web" en Google Cloud, con la URL de retorno
   `https://gwxtdtyazpecindvdmvs.supabase.co/auth/v1/callback`, y pegar ID y secreto en Supabase > Providers > Google.
4. **Apple:** con la cuenta de Apple Developer, activar "Sign in with Apple" en el App ID `app.easycounts`;
   en Supabase > Providers > Apple, poner `app.easycounts` en Client IDs (y un Services ID + clave para web/Android).
5. **Emails en castellano:** cambiar las plantillas de Confirmación y Recuperación (Authentication > Emails)
   y, antes del lanzamiento, un SMTP propio (el de Supabase tiene un límite muy bajo de envíos por hora).
6. Face ID, Apple y la foto necesitan una _development build_ (`npx expo run:ios` o `eas build --profile development`):
   no funcionan en Expo Go.

## Fase 2 · Grupos y enlaces (28 dic–3 ene) · adelantada al 21 dic, en el PR de la fase 2

- [x] Crear grupo con tipo (piso, pareja, viaje, coparentalidad, amigos, otro) y divisa. Coparentalidad activa
      la aprobación previa de gastos extraordinarios.
- [x] Invitar por enlace, QR o WhatsApp; el enlace caduca (7 días), tiene usos máximos y se puede anular.
      Solo se guarda el hash del token.
- [x] Unirse desde el enlace aunque no tengas la app: la web (`/unirse/<token>`) enseña el grupo, deja registrarse
      y retoma la invitación al entrar. También se puede pegar el enlace dentro de la app.
- [x] Miembros sin cuenta (p. ej. hijos) que luego se pueden reclamar al unirse ("soy Bruno").
- [x] Roles owner, admin, miembro y observador con jerarquía; traspasar el grupo, quitar miembros, salir y archivar.
- [x] Auditoría de altas, bajas y cambios de rol.
- [x] Correcciones de la auditoría del 21/12 (ver [AUDITORIA.md](AUDITORIA.md)).
- **Hecho cuando:** Ana crea un grupo, manda el enlace por WhatsApp y Bruno entra en el grupo en menos de 1 minuto.

### Pendiente para cerrar del todo la fase 2 (fuera del código)

1. ~~Subir la migración `fase2_grupos` a Supabase y regenerar los tipos.~~ Hecho el 21/12 (editor SQL; registrada en el historial de migraciones).
2. Enlaces universales (que el enlace https abra la app y no la web): necesita el **Team ID** de Apple
   (`associatedDomains` + `apple-app-site-association` en Vercel) y la **huella SHA-256** del certificado
   de Android (`assetlinks.json`). Mientras tanto el enlace abre la web, que funciona igual.

## Fase 3 · Gastos y saldos (3–9 ene) · adelantada al 21 dic, en la rama fase-3-gastos

Estado al detalle en [PROGRESS.md](../PROGRESS.md). Hecho: repartos (iguales, %, partes, importe fijo), categorías,
aceptación antes de contar, rechazo con motivo, preaprobación de extraordinarios, saldos, pagos con deshacer.
Migración aplicada el 21/12. Exportar CSV/PDF hecho. Pendiente: varios pagadores y divisas en la pantalla, foto del ticket.

- Añadir gasto en menos de 10 segundos: importe, concepto, quién pagó, reparto.
- Repartos: iguales, porcentaje, partes, importes exactos; varios pagadores.
- Divisas con tipo de cambio guardado; foto del ticket; categorías.
- Saldos del grupo, "quién debe a quién" simplificado y registrar pagos.
- Coparentalidad: gastos extraordinarios que requieren aprobación previa.
- **Hecho cuando:** los saldos de la app coinciden céntimo a céntimo con un caso real exportado de Tricount.

## Fase 4 · Banco (7–15 ene)

- Conectar cuenta con el agregador PSD2 elegido (el 7 de enero), primero en sandbox.
- Importar movimientos (solo lectura), asignarlos a un grupo y convertirlos en gasto.
- Reglas automáticas ("Iberdrola → Piso").
- Las credenciales del agregador viven solo en Edge Functions; la app nunca las ve.

## Fase 5 · Seguridad, avisos y exportes (12–19 ene)

- Notificaciones push (gasto nuevo, aprobación pendiente, te han pagado).
- Informe PDF firmado con hash para abogado o juzgado; exportar CSV.
- Historial de auditoría visible para el grupo.
- Textos legales definitivos dentro de la app.

## Fase 6 · Pruebas, beta y tiendas (19–30 ene)

- Pruebas de extremo a extremo en dispositivos reales, beta cerrada (TestFlight y Play Internal).
- Fichas de App Store y Google Play, capturas, política de privacidad pública.
- Envío a revisión con margen (Apple puede tardar varios días).

## Riesgos conocidos

- La revisión de Apple y Google no depende de nosotros: hay que enviar antes del 24 de enero.
- El banco real depende de que el agregador apruebe la verificación de la empresa (KYB). Sin eso se lanza con sandbox o con importación manual.
- El nombre EasyCounts no está aún comprobado en OEPM/EUIPO.
