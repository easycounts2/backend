---
name: release-stores
description: Preparar easycounts para Google Play, App Store y EAS (compilaciones, fichas, Data Safety, etiquetas de privacidad, personas de prueba) y decir si se puede publicar. Úsala al hablar de tiendas, compilaciones, beta o fecha de lanzamiento. Prepara; nunca envía.
---

# Preparar tiendas

**Entra:** qué toca (compilación, ficha, prueba cerrada, revisión). **Sale:** tabla de puertas con su evidencia, textos listos para pegar y los pasos exactos de Sergio.

**Nunca envía, publica, paga ni acepta condiciones.** `eas submit`, `eas update` y la compilación `production` están bloqueadas a propósito.

## Procedimiento

1. Mira el estado real, no el escrito: `eas.json`, `app.json` (¿hay `extra.eas.projectId`?), `npx expo-doctor`.
2. Compila solo `preview` o `development` (`docs/MOVIL.md`). Sin cuenta de Expo no hay compilación: dilo y para.
3. Ficha y formularios desde `docs/TIENDAS.md`. Compara cada dato declarado con lo que hace el código (`src/lib/analytics/catalog.ts`, migraciones, permisos de `app.json`): una declaración falsa retira la app.
4. **Vuelve a leer las reglas oficiales** (support.google.com, developer.apple.com) con fecha de hoy: cambian y las webs de terceros se equivocan.
5. Calcula las fechas hacia atrás desde el 30/01, con días de revisión.

## Puertas (todas o no se publica)

| Puerta | Evidencia que vale |
| --- | --- |
| Dinero y privacidad | `check.sh --lentos` en verde y ningún «Bloquea» abierto en `PROGRESS.md` |
| Dos personas | Rondas reales anotadas en `QA.md`, no simuladas |
| Legal | Nombre del profesional y fecha de la revisión |
| Pagos | Cobro apagado, o validado por Jorge y probado en modo de prueba |
| Declaraciones | Cada dato con el archivo que lo demuestra |
| Móvil real | Modelo, versión y compilación |
| OK de Sergio | Sus palabras y la fecha |

## Checks

- [ ] Cada puerta en verde tiene evidencia enlazada; «debería» es rojo.
- [ ] Prueba cerrada: 12 personas dentro 14 días **seguidos**, contados desde la número 12.
- [ ] Paquete correcto: la prueba cerrada pide AAB (perfil `production`, que necesita el OK de Sergio); `preview` solo da un APK para instalar a mano.
- [ ] La ficha no promete banco, pagos ni validez legal.
- [ ] Capturas de la app real con datos inventados.

## Errores conocidos

- 23/12: el plan daba por hecha una cuenta personal. Google obliga a cuenta de organización a quien ofrece servicios financieros; un reparto de gastos no mueve dinero, pero la ficha va en Finanzas. Hay que contestar bien «Financial features» y confirmarlo con Google antes de crear la cuenta.

**Actualízala** tras cada rechazo de una tienda: motivo literal, arreglo y puerta nueva si hace falta.
