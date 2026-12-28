# Riesgos, por impacto

Auditoría del 23 y 24/12/2026. «Reproducido» = se ejecutó y pasó. Sustituye a cualquier lista anterior.

## Encontrados y arreglados en la rama `infra-confianza`

**En producción, en la base, desde el 24/12:** todos salvo el 6. El 13 se cerró el 27/12, al encender los límites. Del 6, los nombres ya se borran, pero los archivos de los recibos quedan apuntados y no se borran hasta desplegar `bandeja`.

| # | Gravedad | Qué pasaba | Prueba |
| --- | --- | --- | --- |
| 1 | Bloquea | Quien administra bajaba a otra persona a «observador» y le cargaba 1.000 €: contaban sin preguntarle | `nadie_decide_por_otro_test.sql` |
| 2 | Bloquea | Quien apuntó un gasto cerraba sola una disputa ajena «respondiendo» a una pregunta que no existía | ídem |
| 3 | Bloquea | Una tercera persona cerraba la disputa de otra al aceptar; y volver a guardar un gasto preaprobado, también | ídem |
| 4 | Bloquea | Con la respuesta perdida, «Corregir» y volver a confirmar apuntaba **53,50 € en vez de 26,75 €** | `scripts/e2e/pagos.cjs` |
| 5 | Bloquea | Tras borrar la cuenta, el nombre seguía en el historial del grupo | `privacidad_y_borrado_test.sql` |
| 6 | Bloquea | Al borrar la única cuenta de un grupo quedaban para siempre los nombres de los hijos y los recibos | ídem |
| 7 | Importa | El grupo podía leer si aceptaste publicidad, cuándo aceptaste las condiciones y tu idioma | ídem |
| 8 | Importa | Un perfil podía apuntar su foto a una web externa que rastrea a quien la abre | ídem |
| 9 | Importa | Un enlace caducado enseñaba los nombres de las personas sin cuenta | `permisos_cruzados_test.sql` |
| 10 | Importa | Una persona observadora decidía gastos; un invitado sin cuenta con rol de administración activaba la aceptación automática; un grupo archivado se movía | `nadie_decide_por_otro_test.sql` |
| 11 | Importa | Que un reparto sume el total solo lo garantizaba una función | `dinero_en_la_base_test.sql` |
| 12 | Importa | Los cambios de roles, reglas y accesos no llevaban huella | `registro_de_permisos_test.sql` |
| 13 | Importa | Sin límites de uso, salvo en métricas | `limites_y_salud_test.sql`, `atacante.cjs` |

## Abiertos

| # | Gravedad | Riesgo | Qué lo cierra | Quién | Revisar |
| --- | --- | --- | --- | --- | --- |
| A | **Bloquea datos reales** | **Producción no tiene copias de seguridad** (plan gratuito) | Plan de pago con copias, o copia diaria con `scripts/copia.sh`; y un ensayo en Supabase, que aquí solo se ha hecho en Postgres | Sergio (gasto) | Antes del 05/01 |
| B | **Bloquea datos reales** | Sin prueba de penetración ajena ni evaluación de impacto firmada (`docs/EIPD_BORRADOR.md`) | Profesional externo | Sergio y Jorge | Antes del 05/01 |
| C | Importa | No hay entorno de pruebas en la nube: desarrollo local y producción | Segundo proyecto de Supabase, gratuito, con datos inventados | Sergio | 05/01 |
| D | Importa | El trabajador de la bandeja no está desplegado: los recibos de grupos borrados quedan encargados, no borrados; el tipo real de los archivos no se revisa | `docs/OPERACION.md` §3 | Sergio | 05/01 |
| E | Importa | Contraseñas filtradas, mínimo de 10, Apple, Google y passkeys sin activar; sin aviso de dispositivo nuevo | `docs/ACTIVAR.md` | Sergio | 05/01 |
| F | Importa | La sesión de la web está en el almacenamiento del navegador | Aceptado: la cookie protegida exige un servidor propio. Lo mitiga la política de contenido | — | 30/03 |
| H | Importa | Una dirección de recibo ya entregada vale 10 minutos aunque se salga del grupo. **Con Supabase Pro puede durar más:** su CDN guarda la respuesta aunque la dirección caduque | Aceptado lo primero. Lo segundo, probarlo antes de un recibo real (`docs/INFRAESTRUCTURA.md`) | Claude y Sergio | Al pasar a Pro |
| I | Nit | Cambiar **a mano** en la base solo el importe, sin el reparto, no se impide: se detecta cada noche | Una línea; choca con una prueba protegida (`DECISIONS.md`) | Sergio | 05/01 |
| J | Nit | `npm audit`: 24 avisos en dependencias de la app, 2 altos (`css-select`, `domutils`, por `react-native-svg`) | Aceptado: no procesamos CSS ni HTML de nadie. Actualizar con Expo | — | 25/01 |
| K | Nit | Sin antivirus: se comprueba qué es el archivo, no qué lleva dentro un PDF | Aceptado | — | 30/03 |
| L | Nit | `registro_encadenado_test.sql` falla entre las 00:00 y la 01:00 de España, también en `main` | Fijar la hora en la prueba, que está protegida | Sergio | — |
| M | Nit | Un intento que acaba en error no cuenta para los límites: la base lo deshace entero, contador incluido. Quien prueba enlaces de mediador al azar no llega al tope de 120 por hora | Aceptado: el enlace lleva unos 180 bits de azar. Contarlos exigiría un servidor delante | — | 30/03 |
| N | Importa | Con el silencio pactado, quien administra puede acortar después el plazo para decidir (hasta 1 día) sin que los demás lo vuelvan a aceptar | Que el silencio pactado guarde el plazo que se aceptó | — | 25/01 |
| O | Importa | Una devolución no quita el pase: el aviso de cobro solo sabe alargarlo. Hoy no afecta a nadie, con el cobro apagado y sin desplegar | Migración con la baja y su prueba, antes de encender el cobro | Claude, con OK de Sergio | Antes de cobrar |
| P | Importa | Nadie se entera de un fallo de la app en producción: la pantalla de error no avisa | Hecho en la rama `errores-app`: recuento por día sin persona ni mensaje (`errores_de_la_app_test.sql`). Falta aplicar `20261228150000` y que alguien mire `salud()`. No ve los fallos sin sesión iniciada ni los que no tumban la pantalla | Sergio aplica | 05/01 |

## Decisiones de producto que la seguridad no puede tomar

1. **Un pago reduce la deuda antes de que lo confirme quien cobra.** Y quien cobra puede anular un pago que ya confirmó.
2. **Quien apuntó un gasto puede borrarlo o editarlo solo, aunque ya contara:** la deuda desaparece sin preguntar a quien pagó. Queda en el historial.
3. Las tres ya abiertas en `PROGRESS.md` («Decide Sergio»): editar un preaprobado y gastos con quien ya salió. Activar solo la aceptación automática: resuelto en la rama `aceptacion-de-todos`, sin publicar.
