---
name: verify
description: Arrancar easycounts y recorrerlo como dos personas en el navegador, con datos inventados. Úsala antes de decir que un flujo funciona (alta, invitación, gasto, aprobación, pago, sin conexión) o cuando pidan «pruébalo». No para revisar solo SQL o diseño.
---

# Verificar usando la app

**Entra:** qué flujo cambió. **Sale:** tabla de casos con OK o FALLA, uno que debía fallar, rutas de las capturas y lo que no se pudo probar.

## Procedimiento

1. `scripts/check.sh --lentos`. Prepara solo Postgres, PostgREST y Playwright, exporta la web y recorre Ana y Bruno en dos iPhone simulados. La web exportada es la del código actual: va sellada, porque una exportación vieja daría un verde falso.
2. Mira las capturas de `/tmp/e2e/shots` del flujo que cambió. El guion comprueba textos; solo mirando se ve algo cortado o tapado.
3. Si el flujo no está en `scripts/e2e/flow.cjs` o `segunda-persona.cjs`, añade el paso allí. Un clic a mano no protege mañana.
4. **Haz fallar algo a propósito**: enlace revocado, importe que no cuadra, doble toque, red cortada (`context.setOffline(true)`). Si no hay forma de verlo en rojo, el caso no prueba nada.
5. `GALERIA=1 scripts/e2e/run.sh` si el cambio toca varias pantallas (21 pantallas, móvil y escritorio, con axe).

## Checks

- [ ] «TODO VERDE», no «VERDE PARCIAL».
- [ ] La segunda persona termina el flujo sin que la primera toque nada que no tocaría en la vida real.
- [ ] Un caso que debía fallar, falló, y con un mensaje que entiende una persona.
- [ ] Consola sin errores en los dos móviles.
- [ ] Capturas miradas, no solo generadas.

## Qué no demuestra

Móvil real, cámara leyendo el QR, vibración, 60 fps, lector de pantalla, correo de confirmación ni Supabase de producción. Dilo siempre. Un tiempo con pausas simuladas es una estimación.

## Errores conocidos

- 22/12: el recorrido pasaba y en producción el botón «Unirme» se quedaba bloqueado: solo se probaba con cuenta. Hoy hay un caso sin cuenta.
- 22/12: PGRST201 en la lista de grupos; las pruebas unitarias simulan el servidor y no lo ven. Por eso se usa PostgREST de verdad.
- 23/12: `run.sh` reutilizaba `/tmp/e2e/dist` aunque el código hubiera cambiado. Corregido con el sello.
- 23/12: Metro sirvió un módulo viejo desde su caché aun reexportando. `run.sh` exporta con `-c`; si exportas a mano, también.
- 23/12: un aviso de error salía detrás de la barra de botones. El texto estaba en la página, así que solo se ve en la captura.
- 27/12: la pantalla del acuerdo pedía datos sin parar y a quien entró sin cuenta le ofrecía un botón que el servidor rechazaba. El recorrido solo miraba textos y solo con cuentas. Hoy `acuerdo.cjs` cuenta las peticiones de las 15 pantallas del grupo en reposo y lleva una invitada.

**Actualízala** cuando un fallo llegue a producción habiendo pasado esto: caso nuevo en el guion y una línea aquí.
