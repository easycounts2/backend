# Auditoría del sistema de trabajo · 23/12/2026

Punto de partida: `main` en `967dbed`. Durante el trabajo se fusionó el PR 31 (registro encadenado); ya está integrado, y las cifras de la tabla son las de antes. Producción se miró solo en lectura. La auditoría del código del 21/12 está en `git show 967dbed:docs/AUDITORIA.md`; sus hallazgos están corregidos.

## Tabla

| Área | Existe | Falta | Sobra | Riesgo | Acción |
| --- | --- | --- | --- | --- | --- |
| Herramienta | Claude Code 2.1.357, Opus 5.6 | Esfuerzo por tipo de tarea | — | Bajo | `docs/TRABAJO.md`: plan primero en dinero, privacidad y flujos |
| Instrucciones | `AGENTS.md` (53 líneas) | Producto, usuarios, porqués, límites | Manual genérico de Expo, reglas sin motivo | Medio | `CLAUDE.md` de 43 líneas; `AGENTS.md` apunta a él |
| Memoria | `PROGRESS` (367 líneas), `DECISIONS`, `DISENO`, `QA` | Gusto, criterio de revisión | Historial y listas cerradas en `PROGRESS`; `PLAN.md` con fechas caducadas | Medio | Estado en una página; `TASTE.md` y `REVIEW.md` |
| Skills, agentes | Ninguno del repo | Los cinco procedimientos repetidos | — | Medio | Cinco skills y un revisor |
| Permisos | Solo un plugin activado | Todo: deny, ask, hooks | — | **Alto** | 111 deny, 5 ask, 9 allow exactos y hook que lee la orden entera |
| Pruebas | 354 de Jest, 21 archivos SQL, dos personas en navegador | Dos conexiones a la vez | — | **Alto** | `aceptacion_concurrencia_test.sh` |
| `db:test` | 18 archivos | 3 que el CI sí pasaba | Lista escrita a mano en dos sitios | Medio | `scripts/db.sh` los descubre solos |
| Dos personas | Guion bueno | No estaba en CI; reutilizaba una web exportada vieja | — | **Alto** | Trabajo propio en CI y sello del código |
| CI | Tipos, lint, Jest, SQL, PostgREST | Formato, claves, dos personas, Postgres 17 como producción | — | Medio | Mismo `check.sh` más lentos |
| Rama principal | — | Protección, CODEOWNERS, revisión: 30 PR y 0 revisiones en el último | — | **Alto** | CODEOWNERS hecho; la protección, Sergio |
| Repositorio | **Público**, sin claves en todo el historial | — | `backend-easycounts`, vacío | Medio | Buscador de claves; Sergio decide si lo hace privado |
| MCP | Supabase, Vercel, Drive y una docena más en la cuenta | — | Casi todos para este repo | Medio | Solo Supabase y Vercel, en lectura; escrituras bloqueadas o con pregunta |
| Supabase | 25 de 25 migraciones aplicadas (27 de 27 tras el PR 31); sin funciones desplegadas | Contraseñas filtradas desactivado; aviso de errores | — | Medio | Sergio |
| EAS y tiendas | `eas.json`, borradores de ficha | `eas init`, cuentas, compilación, personas de prueba | — | **Alto** | Ruta en `PROGRESS.md` |

## Los tres huecos más peligrosos

1. **Se podía aceptar un gasto que no era el que se vio, y gastar dos veces una preaprobación.** Reproducido con datos inventados; el mismo código está en producción. 354 pruebas en verde no lo veían porque todas usan una sola conexión. Arreglo en la rama `arreglo-aprobacion`, pendiente de aplicar la migración.
2. **Nada impedía publicar sin que nadie lo decidiera.** `main` despliega a producción, no está protegida, y la cuenta que abre los PR es la misma que los fusiona, con permiso de administración. Hooks y reglas reducen el riesgo; solo la protección de la rama lo cierra.
3. **El 30 de enero depende de cosas que aún no han empezado.** Sin `eas init` no hay compilación el 28, y la prueba de Google deja unos 4 días de margen. Además, Google exige cuenta de **organización** a quien ofrece servicios financieros. easycounts no mueve dinero, pero va en Finanzas: confirmarlo con Google **antes** de crear la cuenta personal.

También: la web está en el plan gratuito de Vercel (Hobby), que sus condiciones limitan a uso personal o no comercial (revisado el 27/12). Hay que pasar a Pro, o a otro alojamiento, antes de abrir como negocio. Ver `docs/VERCEL.md`.

## Dónde vive cada cosa

| Qué | Dónde | Quién lo hace cumplir |
| --- | --- | --- |
| Invariantes y límites | `CLAUDE.md` | Pruebas SQL, hooks, permisos |
| Estado y siguiente paso | `PROGRESS.md` | Cierre de tarea |
| Decisiones y quién | `DECISIONS.md` | Revisión |
| Qué es fallar | `REVIEW.md` | Agente `revisor` |
| Gusto | `TASTE.md`; sistema en `DISENO.md` | `design-audit`, `medidas.cjs` |
| Evidencia | `QA.md` | Cierre de tarea |
| Procedimientos | `.claude/skills/` | Evals en `docs/EVALS.md` |
| Brief, sesiones, cierre | `docs/TRABAJO.md` | — |
| Qué no puede cambiar quien escribe | `scripts/protegidos.txt` | deny, hook, guardia del CI, CODEOWNERS |
| Todo verde | `scripts/check.sh` | Hook de fin de turno y CI |

## Qué está activo y qué no

| Pieza | Estado comprobado |
| --- | --- |
| Reglas deny y hook de órdenes | Cargados por Claude Code 2.1.357 en una copia, con un modelo simulado: 8 de 8 acciones prohibidas bloqueadas, 4 de 4 normales permitidas |
| Fin de turno | En rojo devolvió al trabajo 3 veces y a la cuarta soltó avisando |
| `CLAUDE.md`, 5 skills y `revisor` | Aparecen cargados en esa misma prueba |
| Reglas allow | Claude Code las ignora hasta que aceptes la confianza en la carpeta |
| Sandbox | **No activo.** Pedido en la configuración, pero faltan `bubblewrap` y `socat`; en Windows necesita WSL2 |
| Sesión que hizo este trabajo | No cargó la configuración: el repo se añadió con la sesión abierta. Rige en sesiones nuevas |
| CODEOWNERS | Avisa; solo **obliga** con la rama protegida |
| Guardia | Arranca desde el 23/12, con la política del punto 2 de «Solo Sergio»; antes GitHub la bloqueaba. Comprobado en GitHub: el PR 37, que tocaba una prueba e intentaba vaciar la guardia desde su rama, salió en rojo. Solo **obliga** con la rama protegida. Sin probar: que la etiqueta `control-aprobado` la ponga en verde |

Una revisión independiente encontró 5 formas de burlar la primera versión (entre ellas, vaciar la guardia desde la propia rama y colar un `git push` tras cambiar a `main`). Corregidas y añadidas a `scripts/probar-hooks.mjs`: 117 casos.

Límite conocido: reglas y hooks miran lo que Claude escribe, no lo que hace un programa por dentro. No son una frontera de seguridad.

## Consejos

| Consejo | Qué | Motivo |
| --- | --- | --- |
| Contexto corto, memoria en archivos (Remy, Ras Mic) | Adoptado | De 53 líneas genéricas y 367 de estado a 43 y una página |
| Skill desde una ejecución real (Ras Mic) | Adoptado en parte | `verify` y `money-privacy-review` salen de esta sesión; `design-audit` y `release-stores`, de trabajo ya documentado; `pilot-feedback` nace sin ejecución real: no ha habido familias |
| Lo inquebrantable, fuera del prompt (Hallie) | Adoptado | Permisos, hooks, pruebas, CI |
| Fin de turno con salida 2 y límite (Hallie) | Adoptado, con huella | Sin ella repetiría 45 s tras cada respuesta |
| Proteger las pruebas (Hallie) | Adoptado con matiz | Todas las SQL y las de `src/domain` ya fusionadas; las nuevas se pueden escribir. Las de pantallas no: cambian con el diseño |
| Revisor independiente (Hallie) | Adoptado | Un agente nuevo por rama |
| Sandbox (Hallie) | Aplazado | Depende del equipo de Sergio |
| `/goal`, plan, sesiones (freeCodeCamp) | Adoptado como guía | No se puede automatizar desde el repo |
| MCP mínimo (freeCodeCamp) | Adoptado | CLI para todo lo local |
| Plan en casi todo, esfuerzo alto donde sale caro (Cherny) | Adoptado | — |
| Medir resultados y no líneas (Cherny) | Adoptado; números, aplazados | Sin usuarios no hay nada que medir |
| Andamiaje mínimo (Cherny) | Adoptado | Tres tareas a la vez como mucho; sin carpetas nuevas |
| Varios agentes desde el principio | Aplazado | Primero, uno fiable y la segunda persona |
| Skills de terceros | Rechazado | Ninguna instalada |
| «Programar está resuelto», cifras de productividad | Rechazado | No son hechos de este proyecto |
| Modo sin permisos | Rechazado y desactivado | Dinero y datos de familias |

## Solo Sergio

1. ~~OK a la migración~~ (aplicada el 23/12 como `20261223105616_aceptar_lo_visto`). Los PR 32 y 33 ya están fusionados.
2. ~~Permitir que arranque la guardia~~ (creada el 23/12 con el OK de Sergio). GitHub bloquea `pull_request_target` por defecto en repositorios públicos desde el 02/12/2026. Si hay que rehacerla, en GitHub › Settings › Actions › Policies:
   - Nombre `guardia`, estado Active.
   - Workflows: solo la ruta `.github/workflows/guardia.yml`. Nunca `*.yml`: permitiría el evento a cualquier archivo futuro.
   - Restrict events: solo `pull_request_target`.

   Es un permiso seguro para este archivo: corre con la versión de `main`, sin secretos, con lectura y sin ejecutar nada de la rama. No se cambia a `pull_request` porque entonces la propia rama podría apagarla. Si el repositorio pasa a ser privado, la política deja de hacer falta.
3. **Después, y solo cuando la guardia haya salido una vez en un PR, proteger `main`** (GitHub › Settings › Rules › Rulesets › New branch ruleset, `main`, Active, sin nadie en «Bypass»): Restrict deletions; Block force pushes; Require a pull request, con 0 aprobaciones por ahora; Require status checks: «Comprobación rápida (check.sh)», «Dos personas en el navegador y consultas» y «Pruebas y controles protegidos». No pidas revisión de propietarios todavía: los PR salen de `easycounts2` y GitHub no deja aprobar los propios, así que te bloquearías. Si añades otra cuenta, ponla en CODEOWNERS y actívalo con 1 aprobación.
4. **Etiqueta `control-aprobado`** (Issues › Labels): la pones tú cuando un cambio en una prueba protegida es legítimo.
5. **Sandbox en tu Windows:** `wsl --install`; dentro, `sudo apt-get install bubblewrap socat`; abre Claude Code en WSL y comprueba con `/sandbox`. O usa sesiones en la nube.
6. **`eas init`** y las variables de EAS (`docs/MOVIL.md`), antes del 28/12.
7. **Google Play:** resolver el tipo de cuenta y juntar 15 personas para el 05/01.
8. **Supabase:** activar contraseñas filtradas y mínimo de 10 (`docs/ACTIVAR.md`).
9. Decidir si el repositorio sigue siendo público, borrar `backend-easycounts` y elegir el verde.
