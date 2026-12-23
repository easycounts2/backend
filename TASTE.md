# Gusto

Ejemplos aprobados y rechazados, con su porqué. El sistema completo está en `DISENO.md`; aquí solo lo que sirve para decidir.
«Aprobado» significa que lo dijo Sergio. Lo demás va marcado.

## Aprobado

| Qué | Por qué |
| --- | --- |
| El círculo partido **es** la interfaz (dirección B, «Objeto vivo», 22/12) | Contesta «cómo estoy» y «qué me toca». Si se quita, la app podría ser de cualquiera |
| «Tus cuentas, claras. Sin discutir.» | Promete calma sin acusar a nadie. Lema único |
| Titulares grandes, etiquetas pequeñas en mayúsculas, mucho vacío | Pedido desde el primer brief: premium, minimalista |
| Una película de entrada que aterriza en «Crear mi primer grupo» | Termina en una acción, no en un menú |

## Rechazado

| Qué | Por qué |
| --- | --- |
| Degradados, morado, azul, imágenes de archivo | Estética genérica de IA. Veto de Sergio |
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

- **Paleta en la app:** pino `#1F5442`, menta `#CDE6D4`, alba `#F2A25C`, tinta `#14201B`, tiza `#FAFAF7`. Se mide con `scripts/plato/medidas.cjs paleta`: porcentaje de píxeles que son exactamente un token. Última medida (22/12): 98,5–99,1 %.
- **Verde sin decidir:** las instrucciones piden `#173B33`; el kit y la app usan `#1F5442`. Lo decide Sergio. Hasta entonces no se cambia.
- **Intro agresiva, sin personas ni música.** Referencia dada por Sergio el 23/12. «Agresiva» se interpreta como ritmo: gancho en el primer segundo, cortes decididos y ningún plano sin función, no como tono hostil (suposición, sin confirmar). Se comprueba así: 0 personas o manos en los fotogramas, 0 pista de audio, primer cambio visible antes de 1 s. El archivo de referencia no está en el repo; falta que Sergio lo señale.

## Cómo se añade una fila

Solo tras una reacción de Sergio o de una familia de la prueba, con la fecha en `DECISIONS.md` si cambia algo. Una autoevaluación no aprueba nada.
