# Borradores legales · PENDIENTES DE REVISIÓN LEGAL

> **Aviso:** estos textos son borradores preparados por el equipo, **no los ha revisado ningún abogado**.
> No se pueden publicar tal cual. Los huecos entre corchetes ([RAZÓN SOCIAL], [CIF]…) dependen de que exista la sociedad.
> Cuando estén aprobados, se pasan a `src/i18n` (claves `legal.*`) y se sube `CONSENT_VERSION` en `src/lib/legal.ts`, lo que obliga a volver a aceptarlos.
> Responsable de pedir la revisión: Jorge. Fecha límite propuesta: 4 de enero (semana «legal» del plan).

---

## 1. Política de privacidad (borrador v2, 22/12/2026)

**Responsable del tratamiento.** [RAZÓN SOCIAL], con CIF [CIF] y domicilio en [DOMICILIO]. Contacto de privacidad: [EMAIL DE PRIVACIDAD].

**Qué datos tratamos y para qué**

| Datos | Para qué | Base jurídica | Cuánto tiempo |
| --- | --- | --- | --- |
| Nombre, email y foto (opcional) | Crear y mantener tu cuenta | Contrato | Mientras tengas cuenta |
| Grupos, gastos, repartos, pagos apuntados, aceptaciones, mensajes e historial | Prestar el servicio a ti y a tu grupo | Contrato | Mientras exista el grupo. Si borras tu cuenta, los gastos se quedan en el grupo sin tus datos personales |
| Recibos que adjuntas | Justificar un gasto ante el grupo | Contrato | Lo que dure el gasto |
| Datos de nombre o apodo de hijos (coparentalidad) | Repartir gastos de los hijos | Contrato | Lo que dure el grupo. No pedimos fecha de nacimiento, documentos ni datos de salud |
| Token del dispositivo para avisos (si los activas) | Enviarte avisos | Consentimiento | Hasta que los desactives o cierres sesión |
| Métricas de uso (si las activas) | Mejorar la app | Consentimiento | 13 meses, con un identificador aleatorio del dispositivo, nunca ligado a tu cuenta |
| Comunicaciones comerciales (si las aceptas) | Contarte novedades | Consentimiento | Hasta que las retires |
| Pase de grupo (si se paga): quién pagó, plan y fechas | Gestionar la suscripción y la facturación | Contrato y obligación legal | El plazo que marque la ley fiscal |
| Lista de espera del banco (si te apuntas) | Avisarte una vez cuando llegue | Consentimiento | Hasta que llegue la función o salgas de la lista |

**Quién ve tus datos.**
- Las personas de cada grupo ven los gastos de ese grupo, incluidas las observadoras que el grupo invite (por ejemplo, una gestoría o un abogado).
- Un mediador con enlace temporal solo ve lo que el grupo autoriza, durante el plazo fijado.
- No vendemos datos ni los usamos para publicidad.

**Encargados del tratamiento** (proveedores que tratan datos por nuestra cuenta, con contrato):

| Proveedor | Para qué |
| --- | --- |
| Supabase | Base de datos y cuentas, en la Unión Europea (Irlanda) |
| Vercel | Web |
| Cloudflare Turnstile | Protección contra bots, si está activa |
| Expo | Envío de avisos push |
| Apple y Google | Tiendas y avisos |
| RevenueCat y Stripe | Pagos del pase de grupo, cuando estén activos |

**Transferencias internacionales.** Algunos proveedores son de EE. UU. Se amparan en el Marco de Privacidad de Datos UE-EE. UU. o en cláusulas contractuales tipo. [Revisar proveedor por proveedor.]

**Lo que se hace en tu dispositivo.**
- La lectura de recibos con la cámara se hace en el móvil. En la web, el navegador descarga una vez el motor de lectura desde la propia web de easycounts, sin terceros.
- Antes de subir una foto se le quitan la ubicación, la fecha y los datos del móvil.
- Las reglas para compartir desde el banco, los datos de cobro (Bizum/IBAN) y la memoria de categorías se quedan en tu dispositivo.
- La copia para usar la app sin conexión también se guarda en el dispositivo y se borra al cerrar sesión.

**Divisas.** Si apuntas un gasto en otra divisa, pedimos el tipo de referencia del BCE a Frankfurter (frankfurter.dev). Solo enviamos las dos divisas y la fecha.

**Banco conectado.** Hoy no conectamos con ningún banco. Cuando llegue, será a través de un proveedor autorizado (AISP) y esta política se actualizará antes.

**Tus derechos.**
- Puedes ejercer los derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad, y retirar cualquier consentimiento.
- Desde Ajustes puedes descargar tus datos y borrar tu cuenta.
- Para lo demás, escribe a [EMAIL DE PRIVACIDAD]. Respondemos en un mes como máximo.
- Puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).

**Menores.** La cuenta es para mayores de 14 años, edad mínima de consentimiento en España. [Revisar.]

---

## 2. Condiciones de uso (borrador v2, 22/12/2026)

1. **Qué es easycounts.**
   - Una herramienta para apuntar y repartir gastos con otras personas.
   - No es un banco ni una entidad de pago: no guarda ni mueve dinero.
   - Los pagos entre vosotros los hacéis fuera de la app y aquí solo se apuntan.
2. **Tu cuenta.**
   - Eres responsable de lo que apuntas y de tener permiso para invitar a otras personas.
   - Los invitados sin cuenta solo pueden aceptar o rechazar lo que les toca.
3. **Aceptaciones.**
   - Un gasto solo cuenta en los saldos cuando lo aceptan las personas implicadas, salvo que el grupo active la aceptación automática o un silencio pactado.
   - Rechazar exige un motivo.
4. **Historial.** Editar o borrar un gasto aprobado deja constancia visible para el grupo. Los informes con huella (hash) sirven para comprobar que no se han alterado, pero no son un documento oficial.
5. **Sin asesoramiento.** easycounts no da asesoramiento legal, fiscal ni financiero. Los informes de coparentalidad son un resumen de lo apuntado y no sustituyen a un acuerdo ni a una resolución judicial.
6. **Pase de grupo** (cuando esté activo).
   - **Precio y cobertura.** El pase de grupo cuesta [4,99 €/mes o 39,99 €/año, IVA incluido] por grupo. Lo paga una persona y vale para todo el grupo.
   - **Renovación y cancelación.**
     - La suscripción se renueva sola al final de cada periodo, salvo que la canceles al menos 24 horas antes.
     - En iPhone y Android se gestiona y se cancela desde la cuenta de la tienda. En la web, desde [ENLACE AL PORTAL DE CLIENTE].
     - Cancelar no devuelve el periodo en curso, salvo que la ley o la tienda digan otra cosa.
   - **Prueba y beta.**
     - La prueba de 30 días no pide tarjeta y no se convierte en pago sola.
     - Al acabar la prueba o el pase, el grupo vuelve a la versión gratis sin perder datos.
   - **Desistimiento.** Al empezar a usar el pase aceptas su ejecución inmediata. Con ello pierdes el derecho de desistimiento de 14 días (art. 103 m) de la Ley General para la Defensa de los Consumidores). [Revisar redacción.]
7. **Uso aceptable.** No se permite usar easycounts para acosar, para fines ilícitos ni para intentar acceder a datos de otros grupos.
8. **Responsabilidad.** Ponemos los medios razonables para que la app funcione y tus datos estén seguros. No respondemos de los acuerdos económicos entre las personas del grupo.
9. **Baja.** Puedes borrar tu cuenta cuando quieras desde Ajustes. Podemos cerrar cuentas que incumplan estas condiciones, con aviso previo salvo en casos graves.
10. **Cambios.** Si cambian estas condiciones, te lo diremos en la app y tendrás que aceptarlas de nuevo.
11. **Ley y tribunales.** Se aplica la ley española. Como consumidor, puedes acudir a los tribunales de tu domicilio.

---

## 3. Puntos que debe revisar el abogado

- Si los informes de coparentalidad y el acceso de mediadores requieren cláusulas específicas (datos de menores, interés del menor).
- Si alguna parte del producto exige registro ante el Banco de España antes de conectar bancos. Hoy no, porque no se conecta ninguno.
- La redacción del desistimiento para suscripciones digitales y la cláusula de prueba gratis.
- La edad mínima: 14 años o mayoría de edad.
- La lista de transferencias internacionales por proveedor.
- El registro de actividades de tratamiento y si hace falta una evaluación de impacto (EIPD) por los datos de menores en coparentalidad.
