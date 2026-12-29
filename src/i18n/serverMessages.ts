/**
 * Los mensajes de las funciones del servidor llegan en castellano y con los importes en céntimos.
 * Aquí se ponen en el idioma de la app y con el importe como se lee en pantalla.
 * `serverMessages.test.ts` falla si una migración trae un mensaje que no está en la lista.
 */
import { lang as appLang, localeFor, type Lang } from './index';

/** Mensaje del servidor («%» = dato) → inglés. Un dato en céntimos se escribe ya como importe. */
export const SERVER_MESSAGES_EN: Record<string, string> = {
  // Lo que easycounts escribe en el historial de un gasto.
  'Se repite cada semana.': 'It repeats every week.',
  'Se repite cada mes.': 'It repeats every month.',
  'Se repite cada año.': 'It repeats every year.',
  'Repetición en pausa.': 'Repetition paused.',
  'Vuelve a repetirse.': 'It repeats again.',
  'Ya no se repite.': 'It no longer repeats.',
  'Ha cambiado lo que se apuntará en las próximas fechas.': 'What will be added on the next dates has changed.',
  'Gasto corregido: vuelve a pedir permiso.': 'Expense corrected: it asks for approval again.',
  'Ha borrado el recibo que subió.': 'Deleted the receipt they uploaded.',
  'Solo puede borrar un recibo quien lo subió': 'Only whoever uploaded a receipt can delete it',
  'Venció el plazo para adjuntar el recibo: ahora pide permiso.':
    'The deadline to attach the receipt has passed: it now asks for approval.',
  'Aceptado por silencio pactado al vencer el plazo.': 'Accepted by agreed silence when the deadline passed.',
  'Se ha retirado un archivo adjunto que no era una foto ni un PDF.':
    "An attachment that wasn't a photo or a PDF has been removed.",
  // Denuncias.
  'easycounts ha retirado textos de este gasto que incumplían las condiciones. Los importes no cambian.':
    "easycounts has removed text from this expense that broke the terms. The amounts don't change.",
  'Contenido retirado': 'Content removed',
  'Tu cuenta está bloqueada: puedes ver y descargar lo tuyo, pero no hacer cambios.':
    "Your account is blocked: you can see and download what's yours, but not make changes.",
  'Las denuncias todavía no están abiertas': "Reports aren't open yet",
  'Indica qué quieres denunciar': 'Say what you want to report',
  'Elige un motivo': 'Choose a reason',
  'No encontramos lo que quieres denunciar': "We can't find what you want to report",
  'Di dónde está: el grupo, la persona o el enlace': 'Say where it is: the group, the person or the link',
  'Cuenta qué pasa, aunque sea en una frase': "Tell us what's wrong, even in one sentence",
  'Ese correo no parece válido': "That email doesn't look valid",
  'Una decisión no se cambia: se toma otra': "A decision isn't changed: another one is made",
  'Hace falta un correo real que lea alguien': 'A real email that someone reads is needed',
  'No hay ningún gasto ni persona con ese identificador': 'There is no expense or person with that identifier',
  'Eso no está oculto': "That isn't hidden",
  'No hay ninguna denuncia con esa referencia': 'There is no report with that reference',
  'La acción es nada, ocultar, mostrar, bloquear o desbloquear':
    'The action is nada, ocultar, mostrar, bloquear or desbloquear',
  'Escribe por qué y quién lo decide': 'Write why and who decides',
  'Di sobre qué gasto o persona': 'Say which expense or person',
  'Esa persona no tiene cuenta': "That person doesn't have an account",
  // Edad.
  'Confirma que tienes 18 años o más para continuar.': 'Confirm that you are 18 or older to continue.',
  // Gastos que se repiten.
  'Ese envío ya se usó para otro gasto recurrente': 'That submission was already used for another recurring expense',
  'Solo quien lo apuntó o un administrador puede hacer que se repita':
    'Only the person who added it or an admin can make it repeat',
  'Indica cada cuánto se repite': 'Say how often it repeats',
  'Este gasto ha cambiado desde que lo abriste. Revísalo antes de repetirlo.':
    'This expense has changed since you opened it. Check it before repeating it.',
  'Este gasto ya se repite. Cambia cada cuánto en Gastos recurrentes.':
    'This expense already repeats. Change how often in Recurring expenses.',
  'No se repite un gasto rechazado o en disputa. Resolvedlo antes.':
    "A rejected or disputed expense doesn't repeat. Resolve it first.",
  'Un gasto extraordinario no se repite solo: cada uno necesita su visto bueno':
    "An extraordinary expense doesn't repeat by itself: each one needs its own approval",
  'Lo pagaron varias personas. Para repetirlo tiene que pagarlo una sola.':
    'Several people paid for it. To repeat it, only one person can pay.',
  'Alguien de este gasto ya no participa en el grupo. Edítalo antes de repetirlo.':
    'Someone in this expense no longer takes part in the group. Edit it before repeating it.',
  'Falta la clave del envío': 'The submission key is missing',
  'El reparto no es válido': "The split isn't valid",
  'Los importes de cada persona tienen que sumar el total': "Each person's amount must add up to the total",
  'Demasiadas peticiones seguidas. Espera un momento y vuelve a intentarlo.':
    'Too many requests in a row. Wait a moment and try again.',
  'Este gasto está en disputa: la retira quien la abrió, o se corrige el gasto':
    'This expense is disputed: whoever opened the dispute withdraws it, or the expense is corrected',
  'No hay ninguna pregunta por responder en este gasto': "There's no open question on this expense",
  'Quien observa no paga ni entra en el reparto. Cambia antes su papel en el grupo.':
    "Observers don't pay or share expenses. Change their role in the group first.",
  'El gasto no cuadra: lo pagado y lo repartido tienen que sumar el importe':
    "The expense doesn't add up: what was paid and what is shared must equal the amount",
  'Un gasto no puede contar sin que todos lo hayan aceptado': "An expense can't count until everyone has accepted it",
  'Un pago no se cambia: se anula y se apunta otro': "A payment can't be changed: void it and record another",
  'Ese pago ya se registró con otros datos. Revisa los pagos del grupo antes de repetirlo.':
    "That payment was already recorded with different details. Check the group's payments before repeating it.",
  'Antes de salir, nombra a otra persona propietaria del grupo': 'Before you leave, make someone else the group owner',
  'Crea tu cuenta para hacer esto': 'Create your account to do this',
  'Código no válido': 'Invalid code',
  'Demasiados eventos en un envío': 'Too many events in one go',
  'Divisa no válida': 'Invalid currency',
  'El enlace ha caducado o ya no está activo': 'The link has expired or is no longer active',
  'El enlace no es válido': "The link isn't valid",
  'El enlace no es válido, no está aprobado por todos o ha caducado':
    "The link isn't valid, hasn't been approved by everyone or has expired",
  'El grupo está archivado': 'The group is archived',
  'El grupo necesita un nombre': 'The group needs a name',
  'El importe en la otra divisa no es válido': "The amount in the other currency isn't valid",
  'El importe es demasiado alto (máximo 1.000.000)': 'The amount is too high (1,000,000 at most)',
  'El importe no coincide con el tipo de cambio (esperado % céntimos)':
    "The amount doesn't match the exchange rate (expected %)",
  'El importe tiene que ser mayor que cero': 'The amount must be greater than zero',
  'El pago (% céntimos) es mayor que la deuda pendiente (% céntimos)':
    'The payment (%) is larger than the outstanding debt (%)',
  'El periodo no puede pasar de 5 años': "The period can't be longer than 5 years",
  'El recibo no se ha subido': "The receipt wasn't uploaded",
  'El recibo ya forma parte de lo que se ha aceptado: se puede cambiar, pero no quitar':
    'The receipt is part of what was accepted: you can replace it but not remove it',
  'Los porcentajes tienen que sumar 100': 'The percentages must add up to 100',
  'El reparto (% céntimos) no coincide con el total (% céntimos)': "The split (%) doesn't match the total (%)",
  'El tipo de cambio tiene que ser positivo': 'The exchange rate must be positive',
  'Elige al menos una persona para repartir': 'Choose at least one person to split with',
  'Elige quién paga y quién cobra': 'Choose who pays and who gets paid',
  'Elige un periodo válido': 'Choose a valid period',
  'Elige una categoría o un hijo (el reparto general está en Ajustes)':
    'Choose a category or a child (the general split is in Settings)',
  'Elige una divisa distinta de la del grupo': "Choose a currency other than the group's",
  'Esa persona no pertenece al grupo': "That person isn't in the group",
  'Esa preaprobación no está aprobada': "That approval hasn't been given",
  'Esa preaprobación no existe': "That approval doesn't exist",
  'Esa preaprobación ya está decidida': 'That approval has already been decided',
  'Esa preaprobación ya se usó en otro gasto': 'That approval has already been used for another expense',
  'Esa regla no existe': "That rule doesn't exist",
  'Escribe la respuesta': 'Write the answer',
  'Escribe quién es (por ejemplo, «Mediadora Laura Gómez»)': 'Say who it is (for example, "Mediator Laura Gómez")',
  'Escribe qué necesitas saber': 'Write what you need to know',
  'Escribe tu nombre para que sepan quién eres': 'Enter your name so they know who you are',
  'Escribe un nombre': 'Enter a name',
  'Escribe un nombre de hasta 40 caracteres': 'Enter a name of up to 40 characters',
  'Ese acceso está revocado': 'That access has been revoked',
  'Ese acceso no existe': "That access doesn't exist",
  'Ese gasto no existe': "That expense doesn't exist",
  'Ese grupo no existe': "That group doesn't exist",
  'Ese mes ya está cerrado': 'That month is already closed',
  'Ese miembro no pertenece al grupo': "That member isn't in the group",
  'Ese miembro ya no está disponible': 'That member is no longer available',
  'Ese pago está anulado': 'That payment has been cancelled',
  'Ese pago no existe': "That payment doesn't exist",
  'Esta forma de entrar es solo para invitados sin cuenta': 'This way in is only for guests without an account',
  'Esta petición ya está decidida': 'This request has already been decided',
  'Este enlace no necesita aprobación': "This link doesn't need approval",
  'Este gasto ha cambiado desde que lo abriste. Revísalo antes de decidir.':
    'This expense has changed since you opened it. Check it before you decide.',
  'Este grupo funciona sin mensajes: elige un motivo de la lista y no añadas notas':
    'This group works without messages: pick a reason from the list and add no notes',
  'Este grupo pide preaprobación para los gastos extraordinarios':
    'This group requires pre-approval for one-off expenses',
  'Este modo solo lo puede quitar quien lo activó': 'Only the person who turned this on can turn it off',
  'Explica por qué la rechazas': "Explain why you're rejecting it",
  'Explica por qué lo rechazas': "Explain why you're rejecting it",
  'Explica qué no cuadra': "Explain what doesn't add up",
  'Falta la decisión': 'The decision is missing',
  'Falta la versión de los textos legales': 'The version of the legal texts is missing',
  'Formato de porcentajes no válido': 'Invalid percentage format',
  'Hace falta iniciar sesión': 'You need to sign in',
  'Hay importes o personas no válidos en el reparto': 'The split has invalid amounts or people',
  'Hay personas que no son del grupo': "Some people aren't in the group",
  'Hay porcentajes o personas no válidos': 'Some percentages or people are invalid',
  'Indica cada cuánto y desde cuándo': 'Say how often and starting when',
  'Indica en cuántos días hay que adjuntar el recibo': 'Say within how many days the receipt must be attached',
  'Indica quién pagó': 'Say who paid',
  'Indica un importe máximo válido': 'Enter a valid maximum amount',
  'Invitación no encontrada': 'Invitation not found',
  'La fecha de inicio no puede ser de hace más de un año': "The start date can't be more than a year ago",
  'La fecha del gasto no puede ser futura': "The expense date can't be in the future",
  'La fecha del pago no puede ser futura': "The payment date can't be in the future",
  'La fecha del tipo de cambio no puede ser futura': "The exchange rate date can't be in the future",
  'La nueva fecha de inicio pisa gastos ya apuntados': 'The new start date overlaps expenses already added',
  'Las personas observadoras no deciden': "Observers don't decide",
  'Lo pagado (% céntimos) no coincide con el total (% céntimos)': "What was paid (%) doesn't match the total (%)",
  'Los porcentajes deben sumar 100 %% (ahora suman %)': 'The percentages must add up to 100%% (they add up to %)',
  'Miembro no encontrado': 'Member not found',
  'No eres de este grupo': "You're not in this group",
  'No estás en este grupo': "You're not in this group",
  'No existe': "It doesn't exist",
  'No existe en este grupo': "It doesn't exist in this group",
  'Las reglas han cambiado mientras las mirabas. Revísalas y vuelve a aceptar.':
    'The rules changed while you were looking. Check them and accept again.',
  'No formas parte de este grupo': "You're not part of this group",
  'No puedes cambiar las metas de este grupo': "You can't change this group's goals",
  'Esa meta ya no existe': 'That goal no longer exists',
  'No puedes quitar más de lo que has puesto': "You can't take out more than you've put in",
  'No perteneces a este grupo': "You don't belong to this group",
  'No puedes anular este pago': "You can't cancel this payment",
  'No puedes aprobar tu propia petición': "You can't approve your own request",
  'No puedes apuntar gastos en este grupo': "You can't add expenses in this group",
  'No puedes añadir miembros a este grupo': "You can't add members to this group",
  'No puedes cambiar esto en este grupo': "You can't change this in this group",
  'No puedes cambiar gastos en este grupo': "You can't change expenses in this group",
  'No puedes cambiar tu propio rol': "You can't change your own role",
  'No puedes cerrar meses en este grupo': "You can't close months in this group",
  'No puedes decidir en este grupo': "You can't decide in this group",
  'No puedes invitar con ese rol': "You can't invite with that role",
  'No puedes pedir preaprobaciones en este grupo': "You can't ask for approvals in this group",
  'No puedes proponer accesos en este grupo': "You can't propose access in this group",
  'No puedes quitar a esta persona': "You can't remove this person",
  'No puedes registrar pagos en este grupo': "You can't record payments in this group",
  'No puedes usar tu propio código': "You can't use your own code",
  'No se puede cambiar la divisa de un grupo con gastos':
    "The currency of a group that already has expenses can't be changed",
  'No tienes días por usar': "You don't have any days left to use",
  'No tienes que aprobar este gasto': "You don't need to approve this expense",
  'Origen del tipo de cambio no válido': 'Invalid exchange rate source',
  'Origen no válido': 'Invalid source',
  'Para entrar en este grupo hay que pedirlo. Actualiza la página e inténtalo de nuevo.':
    'You need to ask to join this group. Refresh the page and try again.',
  'Para irte usa "Salir del grupo"': 'To leave, use "Leave group"',
  'Petición no encontrada': 'Request not found',
  'Plataforma no válida': 'Invalid platform',
  'Pon un concepto de 1 a 120 caracteres': 'Enter a description of 1 to 120 characters',
  'Quien observa no puede quedarse con los gastos de otra persona':
    "An observer can't take over someone else's expenses",
  'Responde quien apuntó el gasto': 'The person who added the expense answers',
  'Ruta de recibo no válida': 'Invalid receipt path',
  'Solo el propietario puede archivar el grupo': 'Only the owner can archive the group',
  'Solo el propietario puede gestionar administradores': 'Only the owner can manage admins',
  'Solo puede disputarlo otra persona implicada en el gasto': 'Only another person in the expense can dispute it',
  'Solo puedes preguntar por un gasto que tienes pendiente de decidir':
    'You can only ask about an expense you still have to decide on',
  'Solo quien abrió la disputa puede retirarla': 'Only the person who opened the dispute can withdraw it',
  'Solo quien administra el grupo puede cambiar la lista': 'Only group admins can change the list',
  'Solo quien administra el grupo puede cambiar las reglas': 'Only group admins can change the rules',
  'Solo quien administra el grupo puede cambiar roles': 'Only group admins can change roles',
  'Solo quien administra el grupo puede fijar presupuestos': 'Only group admins can set budgets',
  'Solo quien administra el grupo puede invitar': 'Only group admins can invite',
  'Solo quien administra el grupo puede quitar miembros': 'Only group admins can remove members',
  'Solo quien creó el grupo puede usar un código': 'Only the person who created the group can use a code',
  'Solo quien es propietario puede aceptar a alguien que administre': 'Only the owner can accept someone as an admin',
  'Solo quien la creó o un administrador puede borrarla': 'Only the person who created it or an admin can delete it',
  'Solo quien la creó o un administrador puede cambiarla': 'Only the person who created it or an admin can change it',
  'Solo quien la pidió puede cancelarla': 'Only the person who asked for it can cancel it',
  'Solo quien lo apuntó o un admin': 'Only the person who added it or an admin',
  'Solo quien lo apuntó o un administrador puede borrar este gasto':
    'Only the person who added this expense or an admin can delete it',
  'Solo quien lo apuntó o un administrador puede editar este gasto':
    'Only the person who added this expense or an admin can edit it',
  'Solo quien paga, quien cobra o un administrador puede registrar este pago':
    'Only the person paying, the person being paid or an admin can record this payment',
  'Solo quien recibe el pago puede confirmarlo': 'Only the person who receives the payment can confirm it',
  'Solo se puede poner en disputa un gasto que ya cuenta': 'You can only dispute an expense that already counts',
  'Solo se pueden cerrar meses ya terminados': 'Only months that have ended can be closed',
  'Solo se renombran miembros sin cuenta': 'Only members without an account can be renamed',
  'Elige cada cuánto se repite': 'Choose how often it repeats',
  'Elige si es un gasto o un ingreso': "Choose whether it's an expense or income",
  'Esa divisa no vale': "That currency isn't valid",
  'Ese apunte ya no existe': 'That item no longer exists',
  'Falta la fecha': 'The date is missing',
  'Escribe un nombre de hasta % caracteres': 'Enter a name of up to % characters',
  'Solo un administrador puede fijar el reparto acordado': 'Only an admin can set the agreed split',
  'Un miembro sin cuenta no puede administrar': "A member without an account can't be an admin",
  'Una persona aparece dos veces en el reparto': 'Someone appears twice in the split',
  'Usa la función normal de borrar cuenta': 'Use the normal option to delete your account',
  'Usa la función normal de decidir': 'Use the normal option to decide',
  'Ya hay alguien con ese nombre en el grupo': "There's already someone with that name in the group",
  'Ya hay un acceso propuesto o activo: revócalo antes de crear otro':
    "There's already a proposed or active access: revoke it before creating another",
};

/** El servidor llama «recibo» y «preaprobación» a lo que en la app son «tique» y «permiso». */
const SAID_ES: Record<string, string> = {
  'Ha borrado el recibo que subió.': 'Ha borrado el tique que subió.',
  'Solo puede borrar un recibo quien lo subió': 'Solo puede borrar un tique quien lo subió',
  'Venció el plazo para adjuntar el recibo: ahora pide permiso.':
    'Venció el plazo para adjuntar el tique: ahora pide permiso.',
  'Ruta de recibo no válida': 'Ruta de tique no válida',
  'El recibo no se ha subido': 'El tique no se ha subido',
  'El recibo ya forma parte de lo que se ha aceptado: se puede cambiar, pero no quitar':
    'El tique ya forma parte de lo que se ha aceptado: se puede cambiar, pero no quitar',
  'Indica en cuántos días hay que adjuntar el recibo': 'Indica en cuántos días hay que adjuntar el tique',
  'Esa preaprobación no está aprobada': 'Ese permiso no está aprobado',
  'Esa preaprobación no existe': 'Ese permiso no existe',
  'Esa preaprobación ya está decidida': 'Ese permiso ya está decidido',
  'Esa preaprobación ya se usó en otro gasto': 'Ese permiso ya se usó en otro gasto',
  'Este grupo pide preaprobación para los gastos extraordinarios':
    'En este grupo, los gastos extraordinarios piden permiso antes',
  'No puedes pedir preaprobaciones en este grupo': 'No puedes pedir permisos en este grupo',
};

const amount = (cents: number, locale: string) =>
  (cents / 100).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const HOLE = /%%|% céntimos|%/g;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Cada mensaje como patrón, con sus datos por capturar y el sitio donde van en inglés. */
const PATTERNS = Object.entries(SERVER_MESSAGES_EN).map(([es, en]) => ({
  es: new RegExp(
    `^${es
      .split(HOLE)
      .map(escape)
      .reduce((out, part, i) => out + (es.match(HOLE)![i - 1] === '%%' ? '%' : '(.+?)') + part)}$`,
  ),
  en,
}));

/** Un mensaje del servidor listo para enseñar. El mensaje no dice la moneda, así que el importe va sin símbolo. */
export function serverMessage(message: string, language: Lang = appLang): string {
  const money = (s: string) => s.replace(/(-?\d+) céntimos/g, (_, c: string) => amount(Number(c), localeFor(language)));
  if (language === 'es') return SAID_ES[message] ?? money(message);
  for (const p of PATTERNS) {
    const m = p.es.exec(message);
    if (!m) continue;
    const data = m.slice(1).map((x) => (/^-?\d+ céntimos$/.test(x) ? money(x) : x));
    let i = 0;
    return p.en.replace(/%%|%/g, (hole) => (hole === '%%' ? '%' : (data[i++] ?? '')));
  }
  return money(message);
}
