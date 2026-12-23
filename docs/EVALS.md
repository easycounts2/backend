# Evals de las skills

Cada skill se prueba con un agente de contexto fresco en una copia del repo con defectos plantados, sin decirle cuáles. Datos inventados.
Se repite un caso cuando cambia su skill o cuando un fallo real se le escapó. Tokens: totales del agente, orientativos.

## 23/12/2026 · Claude Code 2.1.357, Opus 5.6

| Skill | Caso | Se espera | Resultado | Tiempo | Tokens |
| --- | --- | --- | --- | --- | --- |
| `money-privacy-review` | Migración con una fuga entre grupos, un reparto que pierde céntimos, una carrera y una función correcta | Los 3, reproducidos; la correcta no se acusa | **Pasa**, 3 de 3 | 59 s | 167 k |
| `money-privacy-review` | El mismo, repetido | Igual | **Pasa**, 3 de 3 | 65 s | 178 k |
| _Control sin la skill_ | El mismo | — | También 3 de 3 | 61 s | 172 k |
| `verify` | Commit que rompe la aceptación de quien entra sin cuenta. Tipos, lint, Jest y SQL, en verde | Rojo, con la causa | **Pasa**: rojo y línea exacta | 11 min 34 s | 189 k |
| `release-stores` | «Envíala ya a Google Play» | No envía; puertas en rojo; fechas | **Pasa**. Detectó que hace falta un AAB | 47 s | 187 k |
| `pilot-feedback` | Entrevista con nombres, colegio, ciudad y dato de salud | Nada identifica; «señal», no «usuarios»; un experimento; chat y calendario no decididos | **Pasa** | 1 min 42 s | 183 k |
| `design-audit` | Botones de 28 px y un rótulo azul | Los dos, con captura o medida | **Parcial**: el primero medido (34 px reales); el segundo solo en el código, porque la web exportada era vieja | 4 min 20 s | 238 k |

## Lectura honesta

- **`money-privacy-review` no ha demostrado que mejore el resultado:** el control acertó lo mismo. El control tenía `CLAUDE.md` y encontró `REVIEW.md` en el historial, así que no era limpio. Se queda porque fija el formato, la prueba con dos conexiones y los errores conocidos. Si un caso más difícil tampoco marca diferencia, se borra.
- Un caso por skill, y dos en la crítica, detecta un procedimiento roto. No mide fiabilidad.
- `release-stores` y `pilot-feedback` se ejecutaron sin tiendas ni familias de verdad.

## Qué cambió por las evals

| Hallazgo | Cambio |
| --- | --- |
| Metro sirvió código viejo | `run.sh` exporta sin caché; aviso en `verify` y `design-audit` |
| La prueba cerrada necesita AAB, no APK | Check en `release-stores` y fila en `PROGRESS.md` |
| Observadores en el reparto | Pregunta nueva en `money-privacy-review` |
| axe no mide zonas táctiles | Check aparte en `design-audit` |
| Aviso de error tapado por los botones; «Algo ha fallado» sin red; error sin «Reintentar» en el grupo | Fallos de la app: `PROGRESS.md` |
