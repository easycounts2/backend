# Vercel en el plan gratuito

Revisado el 27/12/2026 en el panel de Uso y en la documentación de Vercel.

## Gasto real, últimos 30 días

El proyecto existe desde el 21/12, así que son unos siete días de trabajo, casi sin público.

| Recurso | Usado | Límite |
| --- | --- | --- |
| **Horas de compilación** (con la cola) | **14 h** en 179 compilaciones; 4 h eran cola | 100 h |
| Almacenamiento de publicaciones | 2,24 GB | 10 GB; al pasarlo puede impedir publicar |
| Datos servidos | 183 MB | 100 GB |
| Peticiones | 1.900 | 1.000.000 |
| Publicaciones al día | — | 100 |

Lo que se gastaba era compilar, no servir. Del 21 al 27/12 hubo 36 fusiones en `main`; el resto, unas 140, eran vistas previas.

## Qué se ha hecho

- `vercel.json` › `git.deploymentEnabled`: solo `main` y las ramas `vista-*`. Para ver un cambio en una dirección de Vercel, súbelo a una rama `vista-loquesea` (sin otra barra en el nombre).
- No se usa «Ignored Build Step»: una compilación cancelada así cuenta igual para el límite diario y la cola.
- Los archivos con huella se guardan 30 días en el navegador. Las páginas y `sw.js` se piden siempre.

## Cuánta gente cabe

Medido en local imitando las cabeceras y la compresión de Vercel: la primera visita baja 1 MB; el registro, 2,5 MB más por la película. Son unas 29.000 altas al mes con 100 GB. Es un cálculo, no una prueba de carga.

## Cuándo deja de valer

- **Uso comercial.** Las condiciones (apartado 4) limitan el plan gratuito a uso personal o no comercial, y Vercel puede retirar un proyecto sin avisar. Su equipo acepta prototipos, y pide Pro cuando se cobra o se piensa cobrar. easycounts piensa cobrar: optimizar no cambia esto.
- **Contrato de encargo de datos:** solo en Pro y Enterprise.
- Pro: 20 $ al mes por persona que publica, más impuestos. Lo decide Sergio.

Fuentes: [condiciones](https://vercel.com/legal/terms), [plan gratuito](https://vercel.com/docs/plans/hobby), [almacenamiento](https://vercel.com/docs/deployment-storage), [ramas](https://vercel.com/docs/project-configuration/git-configuration), [respuesta de su equipo](https://community.vercel.com/t/is-hobby-plan-suitable-for-a-saas-prototype/7205).
