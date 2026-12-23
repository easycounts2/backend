# Marcha atrás

Qué hacer si una versión publicada rompe algo. Primero la web, que se arregla en segundos; la base, casi nunca.

## 1. Volver a la web anterior (menos de un minuto)

Vercel › proyecto `easycounts-web` › Deployments › el anterior que funcionaba › **Instant Rollback**. O `vercel rollback`.

- En el plan gratuito solo se puede volver **a la publicación inmediatamente anterior**. Por eso se publica un PR cada vez y se comprueba antes de fusionar el siguiente.
- Tras volver atrás, Vercel **deja de publicar solo lo que se fusione en `main`**. Cuando el arreglo esté listo: `vercel promote <publicación>` o «Promote to Production».
- Después, revertir también en el código: `git revert -m 1 <fusión>` en una rama y por PR. Si no, la siguiente fusión lo vuelve a publicar.

## 2. La base de datos no se deshace: se arregla hacia delante

Las migraciones se aplican **antes** de publicar y son compatibles con la web anterior: añaden, y los parámetros nuevos tienen valor por defecto. Volver a la web de antes no exige tocar la base. Quitar una columna o una tabla borraría datos de la gente.

Antes de aplicar una migración se comprueba con la web publicada: las consultas de `main` contra la base ya migrada (`scripts/consultas-rest.cjs` lanzado desde una copia de `main`). El 23/12 se hizo con las dos últimas: 40 consultas y 64 llamadas, sin fallos.

Si lo que falla es una función, se crea una migración nueva con el texto que tenía en la migración anterior. **No se edita ni se borra una migración aplicada.**

**Hoy no hay copias de seguridad** (Supabase gratuito). Antes de cualquier cambio que borre o transforme datos: `supabase db dump --data-only -f copia.sql`, guardada fuera del repositorio, y con el OK de Sergio.

### Por migración

| Migración                               | Si da problemas                                                                                                                                                                                                                                            |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `20261224091000_tareas_diarias`         | Parar la tarea: `select cron.unschedule('easycounts-diarias');`. Todo vuelve a avanzar solo al abrir el grupo, como antes. Lo ya limpiado (métricas viejas, invitaciones caducadas, invitados inactivos sin grupo) **no se recupera**                      |
| ↳ límite de métricas                    | Subirlo en `registrar_eventos` con una migración nueva. Mientras tanto solo se pierden métricas                                                                                                                                                            |
| ↳ hora de España                        | `alter function <firma> reset timezone;` en cada función afectada                                                                                                                                                                                          |
| `20261224090000_recurrentes_reparto`    | Volver a la web anterior basta: sin `p_weights` reparte a partes iguales. Ojo: editar un 70/30 desde la web anterior lo deja a partes iguales. No quitar la columna `weights`. No volver a poner `created_by` como obligatorio: impediría borrar la cuenta |
| ↳ quitar un recibo                      | `revoke execute on function public.quitar_recibo(uuid) from authenticated;`                                                                                                                                                                                |
| `20261223182655_devolver_preaprobacion` | Recrear `guardar_gasto` con el texto de `20261223105616`                                                                                                                                                                                                   |
| `20261223105616_aceptar_lo_visto`       | Los pasos están al principio del propio archivo                                                                                                                                                                                                            |
| `20261223091000_sin_mensajes`           | Quitar los disparadores `t_no_messages`. Es una protección para quien no puede hablar con la otra persona: quitarla solo si impide apuntar gastos                                                                                              |
| `20261223083823_registro_encadenado`    | Quitar los disparadores `t_ledger`. Deja un hueco en la cadena: los informes posteriores dirán que no cuadra. Solo en una emergencia                                                                                                                   |
| Anteriores al 23/12                     | Hay datos encima. Solo hacia delante                                                                                                                                                                                                                       |

## 3. La copia para abrir sin conexión (`/sw.js`)

Con red, la página siempre se pide a la red, así que volver atrás en Vercel también la devuelve en los móviles. Si el propio `sw.js` fallase, **borrarlo no basta**: el navegador se queda con el que tiene. Hay que publicar uno que se quite a sí mismo:

```js
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister()),
  ),
);
```

## 4. Después

Anotar en `QA.md` qué falló y añadir la prueba que lo habría visto. Si se vieron datos de otra persona o se perdieron datos, parar y avisar a Sergio y a Jorge: puede haber 72 horas para comunicarlo a la AEPD.
