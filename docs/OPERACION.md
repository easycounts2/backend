# Operación

## 1. Aplicar lo de la rama `infra-confianza`

Primero la base, después la web. Las consultas de la web publicada se han pasado contra la base ya migrada: 40 consultas y 64 llamadas, sin fallos.

1. **Copia antes de nada** (§2) con datos reales. El 24/12 no se hizo: solo se quitaban 3 nombres del historial y los 3 siguen en la ficha de su grupo.
2. **Hecho el 24/12**, con el OK de Sergio: `20261224075917`, `075945`, `080042` y `080100` a las 09:01; `090941`, `091028`, `091054` y `091147` a las 10:11. Funciones, disparadores, reglas, restricciones, columnas y permisos, idénticos a los de la base de pruebas; integridad a cero.
3. Abrir la web, apuntar un gasto y aceptarlo con otra cuenta.
4. **Hecho el 27/12**, con el OK de Sergio: `20261227105628_encender_limites` enciende los límites. Si algo va mal, en segundos: `alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';`
5. A la mañana siguiente: `select public.salud();` tiene que decir `"bien": true`.

Comprobado en producción: `cf-connecting-ip` llega a la base (27/12: una escritura con sesión cuenta por persona y por conexión) y `pg_cron` corre cada noche desde el 25/12. El paso 3 se hizo el 27/12 con una persona invitada (`QA.md`).

## 2. Copias y restauración

**Objetivo propuesto:** perder como mucho 24 horas (RPO) y volver en menos de 4 (RTO). Con dinero de familias conviene la recuperación a un punto concreto, que es de pago.

| Qué | Cómo |
| --- | --- |
| Hacer una copia cifrada | `COPIA_CLAVE=… scripts/copia.sh crear "<url de la base>" ~/copias/easycounts-AAAAMMDD.dump.enc`, desde tu ordenador, con `pg_dump` 17 o posterior (producción es Postgres 17; uno anterior se niega). La URL, la de «Session pooler»: la directa solo va por IPv6. La clave, en un gestor de contraseñas y **no** junto a la copia |
| Ensayar | `scripts/copia.sh ensayar`. 24/12: 40 cuentas, 20 grupos y 1.000 gastos; copia, base borrada y vuelta **idéntica** en 1 s: filas, dinero, registros, reglas y permisos |
| Restaurar en Supabase | **Sin ensayar.** `auth` y `storage` los gestiona Supabase y no se restauran igual que en un Postgres normal. Hay que hacerlo una vez en un segundo proyecto y cronometrarlo |
| Recibos y fotos | No van en la copia. Hace falta copiarlos aparte |

Nunca en GitHub, tampoco como artefacto: el repositorio es público.

## 3. El trabajador de la bandeja (`supabase/functions/bandeja`)

Avisos, borrado de archivos y revisión de recibos. Sin desplegar. Pasos de Sergio:

1. Secretos en Supabase: `BANDEJA_SECRETO` (32 caracteres al azar) y `EXPO_ACCESS_TOKEN`.
2. `npx supabase functions deploy bandeja --no-verify-jwt` (se protege con el secreto).
3. Llamarla cada minuto con `pg_cron` + `pg_net` y el secreto en Vault.
4. Probar un aviso en un móvil real. La respuesta de Expo se contrastó con su documentación el 24/12. **Falta** leer los «receipts» (15 minutos después dicen si Apple o Google aceptaron el aviso): sin eso, un certificado caducado pasaría sin que nadie lo vea.

## 4. Vigilar

`public.salud()` (solo con la clave del servidor) da números, sin datos de nadie. La función responde **503** si algo va mal: basta un vigilante gratuito que la llame y mande un correo.

| Si dice | Qué es | Qué hacer |
| --- | --- | --- |
| `diaria_parada` | La tarea nocturna lleva 26 h sin correr | `select * from cron.job_run_details order by start_time desc limit 5` |
| `cola.apartados` > 0 | Encargos que han fallado 8 veces | `select kind, last_error, count(*) from private.outbox where dead_at is not null group by 1, 2` |
| `integridad` distinto de 0 | Un registro roto o dinero que no cuadra | **Parar y avisar a Sergio y Jorge.** No corregir a mano: antes, copia |
| `errores.ultimos_dos_dias` ≥ 10 | Hay una pantalla que se cae | `select * from private.app_errors order by ultima desc limit 20`. Dice pantalla, versión y línea del código. Si empezó con una publicación, volver a la anterior: `docs/MARCHA_ATRAS.md` |

Hasta desplegar la bandeja (§3), `salud()` deja de estar «bien» una hora después de subir un recibo: su encargo se queda esperando. Vigilar la web y la API, que no dependen de eso: `docs/INFRAESTRUCTURA.md`.

## 5. Entornos

| Entorno | Hoy | Falta |
| --- | --- | --- |
| Desarrollo | Postgres y PostgREST locales, datos inventados | — |
| Pruebas | **No existe** | Segundo proyecto de Supabase y las vistas previas de Vercel (ramas `vista-*`) apuntando a él |
| Producción | Supabase + Vercel | Copias |

## 6. Edad y prueba de aceptación

1. Aplicar `20261227200000_edad_y_prueba`. Nace apagada: la web anterior sigue dando altas.
2. Publicar la web y comprobar un alta con la casilla.
3. Encender: `select private.exigir_edad(true);`. Desde ahí, una cuenta nueva sin la edad confirmada recibe un 403 en todo menos en su perfil, confirmarla o borrarse. Quien tenga abierta la web vieja tiene que recargar.

Si alguien reclama tras borrar su cuenta: `select * from private.buscar_prueba('su@correo');` dice qué aceptó y cuándo. La clave de las huellas está en `private.estado` (`clave_pruebas`): va en la copia y no se cambia, o las pruebas guardadas dejan de poder buscarse.

## 7. Contar sin preguntar, con el sí de todos

1. Aplicar `20261227210000_acuerdo_de_todos`. Nace apagada: todo sigue igual.
2. Publicar la web, que es la que explica qué se propone y deja aceptarlo.
3. Encender: `select private.exigir_acuerdo(true);`. Los grupos que ya contaban sin preguntar se paran hasta que lo acepten todas las personas con cuenta (el 27/12 no había ninguno: comprobarlo antes con `select count(*) from groups where auto_accept;` y `select count(*) from approval_rules where mode <> 'ask';`).

## 8. Recibos y descarga

1. Aplicar `20261227220000_recibos_y_descarga`. Sin interruptor: la web anterior no usa nada de esto.
2. Publicar la web. Al revés, la pantalla del gasto no ofrecería borrar y la descarga fallaría.

Si la app no pudo borrar un archivo, la tarea diaria se lo encarga a la bandeja, que no está desplegada (§3): hasta entonces `cola.pendientes` puede subir. El gasto ya no lo enseña.

## 9. Denuncias

**Publicar:** migración `20261227230000_denuncias_y_avisos`, después la web. Nace cerrado y nadie nota nada.

**Abrir,** solo con un buzón que lea alguien: `select private.abrir_denuncias(true, 'el-correo-real');`. Después, enviar una de prueba y contestarla. Cerrar: `select private.abrir_denuncias(false);`.

**Atender,** en el editor SQL de Supabase. No llega ningún correo al recibir una: hay que mirar cada día. `salud()` deja de estar «bien» si una lleva tres días sin respuesta.

```sql
select * from private.denuncias_pendientes();  -- lo urgente, primero
-- nada, ocultar, mostrar, bloquear o desbloquear · por qué (interno) · quién decide · respuesta que leerá quien denunció
select private.resolver_denuncia('A1B2C-3D4E5', 'ocultar', 'Insulto en el concepto', 'Nombre', 'Hemos quitado el texto.');
```

- Si llegó por el formulario público, el último argumento es el gasto o la persona: `p_sobre => '…'`.
- **Antes de ocultar o bloquear, piensa en quien denunció:** el grupo ve que algo se ha retirado y puede imaginar quién fue. Si hay miedo, pregúntale antes.
- Una imagen de un menor no se contesta y ya está: se denuncia a la policía. El procedimiento lo tiene que fijar el abogado.
- Ocultar un recibo deja de enseñarlo al momento; el archivo lo borra la bandeja (§3), que no está desplegada. Los informes ya generados no cambian.
- Quitar el nombre de alguien sin cuenta: `ocultar` con su ficha.

## 10. Claves

| Clave | Dónde vive | Cambiarla |
| --- | --- | --- |
| Clave del servidor de Supabase | Solo en Supabase | Panel › API Keys. Al momento si se sospecha; cada 6 meses |
| `BANDEJA_SECRETO`, `EXPO_ACCESS_TOKEN` | Secretos de Supabase | Poner la nueva, actualizar la tarea y borrar la vieja; cada 6 meses |
| Clave de las copias | Gestor de contraseñas de Sergio | Cada año. Guardar la vieja mientras exista una copia hecha con ella |
| Clave pública de la app | En la app: no es secreta | — |

**Cifrado adicional por campo:** no se ha puesto. Hoy no guardamos tokens bancarios, y cifrar notas o nombres con una clave a la que llega el mismo servidor no protege de quien entre en él. Será obligatorio para los tokens del banco, con la clave en Vault.
