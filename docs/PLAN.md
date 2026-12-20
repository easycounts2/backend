# Plan de desarrollo por fases

Sigue el calendario compartido "EasyCounts · Calendario de plazos · Jorge y Sergio". Lanzamiento público: **30 de enero de 2027**.
Cada fase termina en un pull request revisable con pruebas en verde.

## Fase 0 · Cimientos (21–23 dic) ✅ en este PR

- [x] App Expo + TypeScript estricto + Expo Router, iOS/Android/web.
- [x] Sistema de diseño con la marca: Pino, Alba, Tinta, Tiza; tipografía Onest; modo claro y oscuro.
- [x] Componentes base accesibles: zonas táctiles ≥ 44 pt, etiquetas para lector de pantalla, texto escalable.
- [x] Núcleo de cálculo en céntimos enteros: repartos (iguales, porcentaje, partes, exactos), saldos, simplificar deudas, divisas. 38 pruebas, incluida una de 2.000 repartos aleatorios.
- [x] Esquema Supabase: perfiles, grupos, miembros con roles (incluido observador), invitaciones, gastos, pagos, repartos, liquidaciones y auditoría inalterable. RLS en todas las tablas y pruebas de seguridad.
- [x] Sesión guardada en Keychain/Keystore.
- [x] CI en GitHub Actions: tipos, lint, pruebas de app, migraciones y RLS.
- [ ] Crear el proyecto de Supabase (desarrollo y producción) y rellenar `.env`. _(Sergio)_

## Fase 1 · Entrada y registro (23–28 dic)

- Bienvenida en 3 pasos (qué es, banco de solo lectura, privacidad).
- Registro e inicio de sesión: email + contraseña con verificación, Iniciar sesión con Apple, Google.
- Recuperar contraseña con enlace profundo `easycounts://auth/callback`.
- Perfil: nombre, foto, divisa por defecto.
- Bloqueo con Face ID / huella / PIN al volver a la app.
- Consentimientos RGPD guardados con fecha (condiciones, privacidad, marketing opcional).
- Borrar cuenta desde la app (obligatorio en App Store).
- **Hecho cuando:** una persona nueva se registra, verifica el email, cierra la app y al volver entra con Face ID.

## Fase 2 · Grupos y enlaces (28 dic–3 ene)

- Crear grupo con tipo (piso, pareja, viaje, coparentalidad, amigos) y divisa.
- Invitar por enlace universal, QR o compartir por WhatsApp; el enlace caduca y se puede revocar.
- Unirse desde el enlace aunque no tengas la app (web → tienda → vuelve al grupo).
- Miembros sin cuenta (p. ej. hijos) y roles: owner, admin, miembro, observador (abogado/mediador, solo lectura).
- **Hecho cuando:** Ana crea un grupo, manda el enlace por WhatsApp y Bruno entra en el grupo en menos de 1 minuto.

## Fase 3 · Gastos y saldos (3–9 ene)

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
