# Configuración fuera del código

Pasos que solo se pueden dar en los paneles de cada servicio. El plan y las fechas están en [PROGRESS.md](../PROGRESS.md).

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
7. **Enlaces universales** (que el enlace abra la app): Team ID de Apple (`associatedDomains` y `apple-app-site-association` en Vercel) y huella SHA-256 del certificado de Android (`assetlinks.json`).
