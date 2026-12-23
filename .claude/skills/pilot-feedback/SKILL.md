---
name: pilot-feedback
description: Convertir entrevistas, pruebas con dos personas o quejas de familias en fallos, hipótesis y el siguiente experimento de easycounts. Úsala cuando lleguen notas, transcripciones o resultados de una prueba con usuarios.
---

# Aprender de las familias

**Entra:** notas o transcripción. **Sale:** hallazgos sin datos personales, ordenados, y **un** siguiente experimento.

## Primero, quitar datos

Antes de escribir nada en el repo (es público): personas → P1, P2; hijos → «hijo»; importes → tramo (menos de 50 €, 50–200 €, más); fuera colegios, ciudades, juzgados, salud y frases que identifiquen. Una cita se queda solo si no identifica y aporta. El original no se copia ni se resume en el repo.
Si aparece violencia, amenazas o miedo a la otra persona, no es un dato de producto: para y avisa a Sergio.

## Procedimiento

1. Separa tres cosas: lo que **hizo** (vale más), lo que **dijo** y lo que **propuso** (es una pista del problema, no el encargo).
2. Busca demanda latente: ¿qué hacen ya por su cuenta? Hojas de cálculo, capturas por WhatsApp, un cuaderno.
3. Cada hallazgo: qué pasó · en cuántas personas de cuántas · gravedad de `REVIEW.md` · hipótesis de causa · cómo se sabría que es falsa.
4. Ordena por gravedad y después por frecuencia. Un fallo de dinero o privacidad visto una vez va primero.
5. Propón un experimento: qué se cambia, con quién, qué número lo decide y cuándo se para.

## Checks

- [ ] Nada permite reconocer a una familia. Relee solo buscando esto.
- [ ] Cada hallazgo dice «n de N». Con menos de 5 parejas se escribe «señal», no «los usuarios».
- [ ] Hechos e interpretación, en columnas distintas.
- [ ] Un solo experimento, con número y fecha.
- [ ] Ninguna función nueva apuntada como decidida: la ruta de enero está cerrada.

## Ejemplos

**Bueno:** «P2 leyó «Pedir entrar» y esperó 40 s mirando la pantalla (1 de 2). Hipótesis: no sabe que falta la otra persona. Falsa si con «Ana tiene que aceptarte» sigue esperando sin avisar.»
**Malo:** «A los usuarios les encanta, pero quieren un chat.»

## Errores conocidos

Ninguno todavía: no ha habido pruebas con familias. Las evals usan entrevistas inventadas.

**Actualízala** tras la primera prueba real (`docs/PRUEBA_DOS_PERSONAS.md`).
