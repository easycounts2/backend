---
name: design-audit
description: Auditar pantallas de easycounts con capturas y medidas (jerarquía, tokens, estados, movimiento, accesibilidad). Úsala cuando cambie una pantalla o pidan revisar, pulir o comparar diseño. No para crear marca ni piezas de redes.
---

# Auditar el diseño

**Entra:** pantallas. **Sale:** captura de cada una, tabla de medidas, tres defectos como mucho por pantalla con su arreglo, y lo que no se pudo juzgar.

## Procedimiento

1. Lee `TASTE.md`. De `DISENO.md`, solo §0 (marca vigente y qué significa cada barra) y §10–11 si tocas viaje o invitación.
2. **Captura antes de opinar.** Prepara con `source scripts/e2e/preparar.sh`, exporta **con `-c`** (la caché de Metro puede enseñar código viejo) y arranca el plató como dice la cabecera de `scripts/plato/servidor.mjs`, y usa `scripts/plato/capturas.cjs <carpeta> [pantallas]`. Móvil 390, escritorio 1280, claro y oscuro. Míralas todas.
3. Mide: `medidas.cjs paleta` y `simbolo`; `revision.cjs axe` y `extremos` (nombres largos, 1.000.000,00 €, 320 px, letra al 200 %, movimiento reducido).
4. Juzga por orden y para en el primero que falle: ¿en 5 segundos se sabe cómo estoy y qué me toca? → ¿hay un solo foco? → ¿estados vacío, cargando, error y sin conexión? → ritmo y espaciado.
5. **Prueba de contención:** quita un elemento. Si no se echa de menos, sobra.

## Checks

- [ ] Cada juicio cita una captura.
- [ ] Paleta: ningún color ajeno a los tokens llega al 0,1 % de la pantalla.
- [ ] axe AA sin incidencias; nada desborda a 320 px.
- [ ] Zonas táctiles de 44 pt o más, **medidas aparte**: axe AA no las mira.
- [ ] Los avisos de error se ven enteros, no detrás de la barra de botones.
- [ ] Una barra en cielo por pantalla como máximo.
- [ ] El símbolo no dice nada falso («al día» solo si lo está).
- [ ] «Movimiento» se marca «sin probar en móvil» si no hubo móvil.

## Ejemplos

**Bueno:** «Saldos, 390 px: el importe (32 px) y el título (32 px) compiten; el ojo va al título. Bajar el título a 19.»
**Malo:** «Se ve premium y muy limpio, 10/10.» Una nota propia no aprueba nada: aprueba Sergio o una prueba con personas.

## Errores conocidos

- 22/12: fogonazo del círculo que solo se veía con el procesador frenado. Prueba con CPU ×4.
- 22/12: rótulos de la barra inferior cortados en móvil web, invisibles en escritorio.

**Actualízala** cuando Sergio rechace algo que esto dio por bueno: fila en `TASTE.md` y, si es medible, un check.
