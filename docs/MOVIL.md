# Móvil real: EAS y compilaciones internas

Estado a 27/12/2026. Todo lo que se puede dejar listo en el código está en `eas.json`, `app.json` y `src/lib/push.ts`.
Lo que falta son cuentas y credenciales que solo puede crear Sergio (nunca se escriben en el chat ni en el repo).

## Perfiles de `eas.json`

| Perfil | Para qué | Distribución | `EXPO_PUBLIC_APP_ENV` |
| --- | --- | --- | --- |
| `development` | Probar con recarga en vivo (cliente de desarrollo) | Interna: APK en Android, ad hoc en iPhone | `development` |
| `preview` | Probar como la app final, entre 2 y 50 personas | Interna: APK en Android, ad hoc en iPhone | `preview` |
| `production` | Tiendas (solo con OK expreso) | Tiendas | `production` |

La versión la guarda EAS (`appVersionSource: remote`) y `production` sube el número de compilación sola.
El perfil `submit` está vacío a propósito: **no se envía nada a revisión sin OK de Sergio**.

## Pasos de Sergio (una vez)

1. ~~Crear cuenta en expo.dev~~ y ~~`eas init`~~: hecho el 27/12. El proyecto es [`@easycountss-team/easycounts`](https://expo.dev/accounts/easycountss-team/projects/easycounts) y su identificador está en `app.json` (no es secreto).
2. ~~Iniciar sesión con `eas-cli`~~: hecho el 27/12 en el ordenador de Sergio. La clave de firma de Android la guarda Expo: **no borrarla**, sin ella las versiones nuevas no actualizan la instalada. GitHub está conectado al proyecto.
3. Variables: nada que hacer. La dirección y la clave publicable de Supabase son públicas y van en `eas.json`, en el perfil `base`. **Un secreto nunca va ahí.** Las tres compilaciones usan la base de datos de producción: no hay otra.
4. Android: `npx eas-cli@latest build -p android --profile preview`. Gratis en la cola gratuita de EAS (puede tardar). Da un enlace para instalar el APK.
5. iPhone: necesita **Apple Developer Program (99 $/año)**. Esto es gasto: decide tú cuándo. Después:
   `npx eas-cli@latest device:create` (registrar los iPhone de prueba) y `npx eas-cli@latest build -p ios --profile preview`.

## Qué funciona y qué credencial falta, por función

| Función | Código | Funciona en | Falta |
| --- | --- | --- | --- |
| Vibración (paso, sello, al día) | `src/lib/haptics.ts` | Android e iPhone en cualquier compilación EAS | Nada; solo probar en un móvil real |
| Leer recibos en el móvil (Apple Vision / ML Kit) | `src/features/expenses/ocr.ts` | Compilaciones EAS (no Expo Go ni web) | Nada; solo probar con 10 tickets reales |
| Avisos push | `src/lib/push.ts`, migración `20261222073909_movil_push` | Activables en Ajustes | **Android:** proyecto de Firebase y `google-services.json` subido a EAS (gratis); **iPhone:** clave APNs de la cuenta Apple Developer; **envío:** función del servidor con un token de acceso de Expo guardado como secreto en Supabase (lo pone Sergio) |
| Widgets (saldo del grupo) | No empezado | — | iPhone: objetivo nativo de WidgetKit (plugin `@bacons/apple-targets`) y App Group, que exige la cuenta Apple Developer. Android: `react-native-android-widget`. Propuesta: dejarlo para después de la beta |
| Entrar con Apple / Google | `src/lib/authActions.ts` | Botones ocultos hasta activarlos en Supabase | Apple: Services ID + clave en Apple Developer. Google: cliente OAuth en Google Cloud. Ambos se pegan en Supabase › Auth › Providers |
| Desbloqueo con Face ID / huella | `src/lib/appLock.ts` | Compilaciones EAS | Nada |

## Avisos push: cómo están hechos

- El permiso se pide solo cuando la persona activa «Avisos en este móvil» en Ajustes, nunca al abrir la app.
- El token se guarda con `guardar_token_push`; la tabla `push_tokens` no se puede leer por la API (ni su dueño).
- Desactivar o cerrar sesión borra el token del dispositivo. Borrar la cuenta los borra en cascada.
- Los invitados sin cuenta no reciben push.
- El envío (pendiente) debe preguntar a `private.quiere_aviso()` antes de mandar nada.

## Comprobación en móvil real (cuando haya compilación)

- [ ] 60 fps en apertura, pliegue 3D, sello y tarjeta final (monitor de rendimiento del menú de desarrollo).
- [ ] Vibraciones distintas en paso, sello y al día.
- [ ] Leer 10 tickets reales: importe correcto en al menos 8.
- [ ] Activar avisos, recibir uno de prueba, desactivar y comprobar que no llegan.
- [ ] Face ID / huella al volver tras 30 s.
