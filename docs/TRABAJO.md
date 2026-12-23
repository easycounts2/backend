# Forma de trabajar

## Brief (toda tarea no trivial)

Objetivo y porqué · Qué leer primero · Fuera de alcance · Terminado significa (checks y evidencia concretos) · Evitar
(errores ya vistos) · Riesgo y si se puede deshacer · Cómo se verifica antes de entregar.

**Primero un plan** si hay arquitectura, dinero, privacidad, migración, flujo nuevo o varios caminos posibles. Después se
ejecuta sin pedir permiso entre pasos reversibles.

## Sesiones

- Una tarea, una rama, un PR. Sesión en la nube o `git worktree` si es larga: un error no toca el trabajo de nadie. Cada copia con su `npm ci`; enlazar `node_modules` acabó vaciando el original.
- Hasta tres en paralelo y solo si no comparten archivos. Migraciones, `src/i18n` y `PROGRESS.md` los toca una sola rama a la vez: son donde chocan.
- La sesión que reparte pide evidencia, no resúmenes, y devuelve lo incompleto.
- `/goal` con una condición comprobable («`scripts/check.sh --lentos` en verde y prueba X en rojo antes del arreglo»), no «mejorar Y».
- Al cambiar de tarea, sesión nueva: lo que importa ya está en los archivos. Si una vía falla dos veces, vuelve al punto anterior y replantea.
- CLI antes que MCP cuando hagan lo mismo. De los MCP conectados este repo solo necesita Supabase y Vercel, para leer.

## Cierre

1. `npm run check`, y `--lentos` si toca un flujo.
2. Revisión por un agente nuevo con `REVIEW.md` y el diff, sin explicarle por qué está bien.
3. `QA.md` si se verificó algo; `PROGRESS.md` siempre; `DECISIONS.md` si alguien decidió.
4. ¿Falló algo que volverá a pasar? Una prueba, si se puede; si no, una línea en los errores conocidos de la skill.
5. Informe: qué cambió, qué lo prueba, qué riesgo queda, qué sigue. Cuatro líneas.

## Qué se mide

Activación, invitación completada, primer gasto, aprobación, retención, errores escapados y días de idea a producción.
Coste por resultado aceptado, no por mensaje. Ni líneas, ni PR, ni número de agentes.
