# Banco conectado: comparativa de agregadores AISP para España

Actualizado el 22/12/2026. **Desde el 27/12 el banco entra en el lanzamiento** (Sergio), cuando un proveedor confirme el acceso. Mientras no lo haya, y desde el 28/12, la app no lo ofrece: «Movimientos» está oculta (`src/features/bank/available.ts`) y la lista de espera no admite altas; quien ya estaba sale desde Perfil. Cómo enlazarlo: `BANCO_ENLAZAR.md`.

**Aviso:** casi ningún proveedor publica precios. Las cifras de abajo proceden de terceros, a menudo competidores, y valen solo como orden de magnitud. Hay que pedir presupuesto por escrito a 3 o 4 de ellos (tarea de Jorge).

## Resumen

| Proveedor | Cobertura en España | Precio (según fuentes) | Alta y contrato | Licencia | Para easycounts |
| --- | --- | --- | --- | --- | --- |
| **Enable Banking** (Finlandia) | CaixaBank, BBVA, Santander, Sabadell, Bankinter, Kutxabank, Unicaja (vía Redsys). Detalles de Santander, Unicaja y Sabadell aún «pendientes» en su documentación | Por volumen (cuentas al mes) con **factura mínima mensual**; bajo petición | Alta propia; **modo restringido gratis con tus propias cuentas** para probar en producción. Producción completa: contrato + KYB de la empresa | Usas la suya | **Primera opción para probar ya** con las cuentas de Sergio y Jorge |
| **Afterbanks** (España) | Más de 100 entidades en España y Portugal, cuentas y tarjetas (según un competidor) | No publicado | Integración en «menos de 48 h» (según su web, sin contrato) | Licencia AISP propia del Banco de España | Pedir presupuesto: especialista local |
| **Unnax** (España) | Agregación PSD2 + *scraping* (dato del proveedor) | No publicado | Comercial | Entidad regulada (comprobar) | Pedir presupuesto |
| **Wealth Reader** (España) | Más de 250 entidades, centrado en inversión | 0 € en pruebas; luego por cuentas conectadas | «Menos de 3 semanas» (según el propio proveedor) | Autorizada por el Banco de España | Menos encaje: su foco es patrimonio |
| **Salt Edge** | Global; España sin detalle público | «Por conector», a medida | Alta propia; sandbox con bancos falsos | Puede operar con la suya | Pedir presupuesto |
| **Tink** (Visa) | Amplia en Europa | Empresa; difícil bajar de **cuatro cifras al mes** (según un tercero) | Ciclo comercial | Usas la suya | Caro para empezar |
| **Yapily** | Fuerte en Reino Unido y Alemania; España sin detalle | ~200–500 £/mes de entrada (según un tercero) | Alta propia + llamada comercial | Usas la suya (sin certificados eIDAS) | Posible; comprobar España |
| **TrueLayer** | Centrado en Reino Unido | ~150–300 £/mes históricamente (según un tercero) | Comercial | Usas la suya | Poco encaje en España |
| **Kontomatik** (Polonia) | España: CaixaBank, BBVA, Sabadell, Caja Rural, Abanca (selección) | No publicado | Comercial | No indicada en su web | Cobertura española incompleta |
| **GoCardless Bank Account Data** (ex-Nordigen) | — | — | **Cerrado a clientes nuevos** desde 2025 y anunciado su cierre a principios de 2027 | — | Descartado |

## Licencia propia (AISP en el Banco de España)

No compensa ahora. Para registrarse como AISP no hace falta capital, pero sí:
- un seguro de responsabilidad civil profesional (algunas aseguradoras rechazan *fintech* sin ingresos);
- un plan de negocio a 3 años, gobierno corporativo, seguridad, prevención del blanqueo y protección de datos.

El plazo legal es de 3 meses con el expediente completo; en la práctica, unos **6–9 meses**. Lo normal al empezar es usar la licencia del agregador.

## Limitaciones de PSD2 en España que afectan al producto

- **Consentimiento:** dura hasta 180 días en la mayoría de bancos; la app ya pide renovarlo cada 180 días.
- **Lecturas en segundo plano:** suelen estar limitadas a **4 al día** por banco cuando la persona no está en la app. El «compartir automático» no puede ser instantáneo.
- **Una sesión por persona:** cada persona puede tener una sola sesión activa por proveedor (Redsys). Al volver a autenticarse se invalida la anterior.
- **Salto a la app del banco:** varía. CaixaBank salta a CaixaBankNow; BBVA, Bankinter y Kutxabank no.

## Recomendación

1. **Ahora (sin coste):** probar Enable Banking en modo restringido con las cuentas de Sergio y Jorge. Así se valida el flujo real de conectar y compartir en la app, sin contrato.
2. **Enero:** Jorge pide presupuesto por escrito a Enable Banking, Afterbanks, Salt Edge y Yapily con el mismo escenario: 1.000 cuentas conectadas al mes, solo lectura, España, consentimiento de 180 días y 4 lecturas al día. Que cada uno diga factura mínima, precio por cuenta, permanencia y plazo de alta.
3. **Después del 30/01:** elegir proveedor y activar el banco en la beta para la lista de espera.

## Lo que necesita cada parte

| Quién | Qué | Cuándo |
| --- | --- | --- |
| Sergio | Cuenta de desarrollador en Enable Banking y la clave de la app (va como secreto en Supabase, nunca en el chat) | Cuando quiera probar |
| Jorge | Pedir presupuestos (plantilla del punto 2) | Antes del 15/01 |
| Jorge | Datos de la empresa para el KYB del proveedor elegido (sociedad constituida, CIF, titular real) | Al contratar |

## Fuentes

- [Enable Banking: especificaciones de España](https://enablebanking.com/docs/markets/es/) y [FAQ](https://enablebanking.com/docs/faq)
- [GoCardless: altas cerradas](https://bankaccountdata.gocardless.com/new-signups-disabled)
- [Open Banking Tracker: proveedores 2026](https://www.openbankingtracker.com/blog/best-open-banking-api-providers-developers-2026)
- [Precios orientativos (autor de open-banking.io, no independiente)](https://dev.to/johnfrandsen/the-cheapest-open-banking-apis-for-small-businesses-and-indie-builders-in-2026-5cab)
- [Wealth Reader sobre Afterbanks (blog de un competidor, generado con IA)](https://blog.wealthreader.com/2026/03/27/afterbanks-que-es-como-funciona-y-las-mejores-alternativas-en-2026/)
- [Kontomatik: cobertura](https://www.kontomatik.com/es/cobertura)
- [Unnax: agregación](https://info.unnax.com/es/mejor-agregacion-cuentas-bancarias-aisp)
- [Crassula: licencia AISP en España](https://crassula.io/es/guides/licenses/aisp/)

## Cómo se conecta un proveedor real

Implementar `BankProvider` (`src/features/bank/types.ts`) con la redirección del proveedor, guardar los movimientos en el servidor en una tabla con acceso solo de su dueño (y añadirla a `fase5_privacidad_test.sql`) y cambiar `getProvider()` en `src/features/bank/hooks.ts`. Las claves, solo en funciones del servidor.
