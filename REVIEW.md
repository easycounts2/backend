# Qué significa fallar en easycounts

Para quien revisa un cambio, con contexto fresco y sin haber escrito el código. Quien lo escribió no se aprueba.

## Gravedad

| Nivel | Qué es | Ejemplos |
| --- | --- | --- |
| **Bloquea** | Alguien ve, paga o acepta lo que no debe | Datos de otro grupo; un importe que no cuadra al céntimo; un gasto o pago duplicado; contar algo sin aceptar; aceptar una versión que no se vio; un enlace caducado, revocado o agotado que deja entrar; perder un registro o su historial; un secreto en el repo |
| **Importa** | El flujo principal se rompe o excluye a alguien | La segunda persona se atasca; sin conexión se pierde lo escrito; error técnico en pantalla; falla AA, el lector de pantalla o 320 px |
| **Nit** | Lo demás | Nombres, estilo. Máximo 3 por revisión; si hay algo que bloquea, ninguno |

## Cómo se informa

- Cada hallazgo lleva `archivo:línea`, el caso concreto (datos de entrada y resultado malo) y cómo se comprobó. Sin eso no es un hallazgo: es una pregunta.
- Se distingue «lo he reproducido» de «lo deduzco leyendo».
- «No he encontrado nada» vale, si se dice qué se miró y qué no.

## Preguntas que ya han encontrado fallos

- ¿Y si pasa **a la vez** en dos móviles? Leer un estado y escribir después sin bloquear la fila es el fallo más repetido.
- ¿Lo que la persona acepta es lo que **vio**, o pudo cambiar entre medias?
- ¿Qué pasa con un invitado sin cuenta, un observador, alguien que salió del grupo y un grupo archivado?
- ¿La consulta nombra la clave foránea si hay dos caminos? (PGRST201 dejó sin lista de grupos a Sergio el 22/12.)
- ¿Funciona con la migración aplicada y el código viejo, y al revés?
- ¿La prueba nueva falla si se quita el arreglo?

## Qué comprueba ya una máquina

No gastes revisión en esto: tipos, lint, formato, claves con forma de secreto, claves de i18n, contraste de la paleta, índices
que faltan, tablas sin regla de acceso, consultas contra PostgREST y el recorrido de dos personas.
