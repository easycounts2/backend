# Gusto

Ejemplos aprobados y rechazados, con su porqué. El sistema completo está en `DISENO.md`; aquí solo lo que sirve para decidir.
«Aprobado» significa que lo dijo Sergio. Lo demás va marcado.

## Aprobado

| Qué | Por qué |
| --- | --- |
| El logo **es** la interfaz (dirección B, «Objeto vivo», 22/12; desde el 27/12, el anillo con dos barras) | Contesta «cómo estoy» y «qué me toca». Si se quita, la app podría ser de cualquiera |
| Gama de azules, no de verdes (27/12) | La pidió Sergio con el logo nuevo. Levanta el veto anterior al azul |
| «Tus cuentas, claras. Sin discutir.» | Promete calma sin acusar a nadie. Lema único |
| Titulares grandes, etiquetas pequeñas en mayúsculas, mucho vacío | Pedido desde el primer brief: premium, minimalista |
| Una película de entrada que aterriza en «Crear mi primer grupo» | Termina en una acción, no en un menú |

## Rechazado

| Qué | Por qué |
| --- | --- |
| Degradados, morado, imágenes de archivo | Estética genérica de IA. Veto de Sergio |
| Tres tarjetas blancas iguales con icono y flecha | No dice nada: ni importe ni estado |
| Balanza, clasificación de quién paga más, avatares en órbita | Convierte un reparto en un juicio entre personas |
| Confeti, rachas, sonidos, cuentas atrás | Es dinero y a veces un conflicto: no se celebra ni se mete prisa |
| Deslizar para aceptar | Un gesto accidental sale caro |
| «Al día» tras un pago parcial | Miente |

## Texto

| Sí | No | Por qué |
| --- | --- | --- |
| «Te toca poner 45,00 €» | «Debes 45,00 €», «moroso», «reclamar» | Describe, no acusa |
| «Explica por qué lo rechazas» | «Error: motivo obligatorio» | Dice qué hacer |
| «Ya está dentro» | «¡Genial! 🎉» | Informa; la emoción la pone la persona |

## Referencias que se miden, no se opinan

- **Paleta en la app:** noche `#113A78`, azul `#0D6AD7`, cielo `#97C9FD`, bruma `#DCE9FA`, tinta `#111B2E`, papel `#F6F9FD`. Se mide con `scripts/plato/medidas.cjs paleta`: porcentaje de píxeles que son exactamente un token. Última medida (27/12): 98,2–99,1 %. Los tonos exactos los propuso Claude; Sergio aún no los ha aprobado.
- **Intro agresiva, sin personas ni música.** Referencia dada por Sergio el 23/12. «Agresiva» se interpreta como ritmo: gancho en el primer segundo, cortes decididos y ningún plano sin función, no como tono hostil (suposición, sin confirmar). Se comprueba así: 0 personas o manos en los fotogramas, 0 pista de audio, primer cambio visible antes de 1 s. El archivo de referencia no está en el repo; falta que Sergio lo señale.

## Cómo se añade una fila

Solo tras una reacción de Sergio o de una familia de la prueba, con la fecha en `DECISIONS.md` si cambia algo. Una autoevaluación no aprueba nada.
