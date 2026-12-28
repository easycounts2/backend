# Infraestructura para los primeros 1.000 usuarios

Revisado el 27/12/2026 contra producción (solo lectura), el código y la documentación de cada proveedor. El criterio lo puso Sergio ese día: infraestructura aburrida, barata y desechable; dinero y privacidad, blindados y probados. **Lo marcado «propuesta» no está decidido.**

## Contraste

| Criterio | Hoy | Falta |
| --- | --- | --- |
| Monolito, sin Kubernetes ni microservicios | **Cumple.** Una base con funciones por dominio y una web estática. No hay servidor propio | — |
| PostgreSQL, datos en la UE | **Cumple.** Postgres 17 gestionado, Irlanda | — |
| Base separada del servidor de aplicación | **Cumple.** Supabase y Vercel | — |
| Escalar en vertical | **Cumple.** Se cambia el tamaño en el panel de Supabase | Umbrales, abajo |
| Archivos fuera del disco | **Cumple.** Almacén privado; en producción hay 0 archivos | Copiarlos aparte: ninguna copia de la base los lleva, tampoco las de pago |
| CDN solo para lo público | **A medias.** La web va por CDN y la API responde `no-store`. Un recibo abierto se quedaba hasta 1 h en el navegador: arreglado para los nuevos en la rama `infra-mil-usuarios` | Comprobar el CDN de Supabase al pasar a Pro, abajo |
| Copias fuera, restauración probada | **No cumple.** Plan gratuito: ninguna copia automática. `copia.sh` solo se ha ensayado en local | `docs/OPERACION.md` §2 |
| Aviso de caída antes que el cliente | **No cumple.** Nadie vigila desde fuera ni hay aviso de fallos de la app | Abajo |
| Vuelta atrás probada | **A medias.** Escrita (`docs/MARCHA_ATRAS.md`), sin ensayar en producción | Un ensayo con OK de Sergio |
| Despliegue reproducible | **A medias.** Web y base salen del repo. La configuración de Auth, no: vive en el panel | Montarlo una vez en un segundo proyecto |
| Permisos por grupo con pruebas negativas, límites, secretos | **Cumple** en las pruebas propias | Prueba de penetración ajena |

## Por qué no un servidor propio

La app no tiene servidor que mover. Supabase aporta sesión, API, almacén y permisos por fila. Llevarlo a una máquina propia pide 4 GB y 2 núcleos como mínimo, 8 GB y 4 recomendados; en Hetzner son de 5,49 a 8,49 € al mes sin IVA. Frente a 25 $ se ahorran unos 15 €, y a cambio pasan a ser nuestros los parches, el correo, las copias y las caídas de madrugada, con recibos y datos de familias dentro. **Propuesta: no migrar.** Se reconsidera si la factura pasa de 150 € al mes o si un requisito legal lo pide.

## Coste

| Momento | Qué | Al mes, sin impuestos |
| --- | --- | --- |
| Hoy, con datos inventados | Todo gratuito | 0 |
| **Antes de la primera familia real** | Supabase Pro: copia diaria de 7 días, sin pausa por inactividad, 100 GB de archivos | 25 $ |
| Antes de abrir como negocio | Vercel Pro, una persona que publica. Incluye el primer año de un dominio `.app` | 20 $ |
| Cuando los ingresos lo paguen | Recuperación a un punto en el tiempo (hasta 2 minutos atrás) | 100 $ más |

Son 45 $, no dos cafés. Hasta tener la última fila, lo peor que puede pasar es perder un día de gastos.

## Qué se queda corto primero

Medido con `scripts/carga.cjs`: 1.000 cuentas, 400 grupos y 20.000 gastos inventados, con Postgres limitado a **un núcleo**. No es la máquina de producción ni incluye red, Auth ni Storage.

| Acción | A la vez | Por segundo | La mitad, en menos de | El 95 %, en menos de |
| --- | --- | --- | --- | --- |
| Abrir un grupo (5 peticiones, 50 gastos) | 10 | 70 | 143 ms | 189 ms |
| Abrir un grupo | 50 | 71 | 687 ms | 1.376 ms |
| Apuntar un gasto | 10 | 173 | 57 ms | 79 ms |
| Apuntar un gasto | 50 | 158 | 226 ms | 903 ms |

Entre pasadas varía en torno a un 10 %. Ningún fallo, y todos los saldos cuadran después. La revisión nocturna de todos los grupos tarda 4 s.

Si las 1.000 personas abriesen la app en los mismos 5 minutos serían 3,3 aperturas por segundo. **La CPU no es el límite; el plan gratuito, sí:**

| Límite gratuito | Se llega con | Con Pro |
| --- | --- | --- |
| 1 GB de archivos | Unos 1.000 recibos de 1 MB (tamaño supuesto) | 100 GB |
| 500 MB de base | Unos 80.000 gastos, a 6 KB cada uno medidos en local | 8 GB |
| 5 GB de descargas al mes | Unas 5.000 aperturas de recibos de 1 MB | 250 GB |
| 50.000 personas activas | No se llega | 100.000 |

## Cuándo se amplía

Se sube el tamaño de la máquina cuando algo de esto se vea **tres días seguidos**, y se anota aquí. Son umbrales de partida, sin contrastar con tráfico real.

| Medida | Umbral | Primero |
| --- | --- | --- |
| CPU | > 70 % sostenida en hora punta | Buscar la consulta lenta en el panel; después, subir |
| Abrir un grupo (95 %) | > 1 s en el servidor | Igual |
| Conexiones | > 45 de 60 | Igual |
| Base o archivos | > 70 % del plan | Limpiar lo caducado; después, subir |
| Respuestas 5xx | > 1 % en una hora | No es tamaño: buscar el fallo |

Partir servicios, balanceadores o réplicas: solo si ya está en una máquina grande y sigue pasando.

## Vigilar desde fuera

Dos comprobaciones, sin desplegar nada, en un vigilante externo con aviso a Sergio y Jorge:

1. `https://easycounts-web.vercel.app/`: responde 200 y contiene «easycounts».
2. `https://gwxtdtyazpecindvdmvs.supabase.co/rest/v1/billing_config?select=currency&limit=1&apikey=<clave publicable>`: responde 200 y contiene «EUR». Pasa por la API y llega a la base; la dirección se comprobó el 27/12. La clave es pública (`.env.example`).

Better Stack incluye 10 vigilantes gratis con aviso por correo, pero anuncia el plan como de uso personal: vale para el piloto y hay que confirmarlo antes de cobrar. El gratuito de UptimeRobot excluye el uso comercial.

**No conectar todavía `salud()`.** Da por malo cualquier encargo con más de una hora de espera, y la bandeja que los vacía no está desplegada: con un solo recibo subido se queda en rojo. En producción está así desde el 28/12 a las 00:32, por el recibo de prueba del 27. Primero, la bandeja (`docs/OPERACION.md` §3); así también avisará si un saldo no cuadra.

## Al pasar a Supabase Pro

Pro enciende solo el «Smart CDN». Según su documentación, una dirección firmada puede seguir sirviéndose desde ese CDN **después de caducar**, hasta que se borre el archivo. Choca con «los recibos no se cachean en CDN». Antes de meter un recibo real:

1. Subir uno inventado, abrirlo y guardar la dirección.
2. A los 11 minutos, pedirla otra vez sin sesión. Tiene que fallar.
3. Si se abre, los recibos pasan a servirse por una función que compruebe el permiso en cada petición.

## Orden propuesto

1. Vigilantes externos: gratis, 10 minutos de Sergio.
2. Supabase Pro el 05/01/2027 (decidido por Sergio el 28/12), y la prueba del recibo de arriba.
3. Restaurar una copia en un segundo proyecto y cronometrarlo. Ahí se ve si el montaje es reproducible.
4. Desplegar la bandeja y conectar `salud()`.
5. Copia aparte de los archivos, antes del primer recibo real.
6. Vercel Pro y dominio, antes de abrir como negocio.

Fuentes: [precios de Supabase](https://supabase.com/pricing), [copias](https://supabase.com/docs/guides/platform/backups), [Smart CDN](https://supabase.com/docs/guides/storage/cdn/smart-cdn), [Supabase en máquina propia](https://supabase.com/docs/guides/self-hosting/docker), [precios de Hetzner](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/), [Vercel Pro](https://vercel.com/docs/plans/pro-plan), [Better Stack](https://betterstack.com/uptime/pricing).
