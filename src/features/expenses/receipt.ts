/**
 * Lectura de recibos: del texto que devuelve el OCR del dispositivo a un borrador de gasto.
 *
 * Todo ocurre en el dispositivo: aquí solo se interpreta texto. Nada de esto se envía al
 * servidor hasta que la persona revisa los datos y guarda el gasto.
 *
 * El texto de un tique es ruidoso, así que la regla es prudente: solo se propone lo que se
 * reconoce con claridad (un total con su palabra clave, una fecha válida, líneas con importe
 * al final). Lo demás se deja en blanco para que la persona lo escriba.
 */
import { type Cents, splitExpense } from '@/domain';

export interface ReceiptLine {
  description: string;
  amountCents: Cents;
}

export interface ParsedReceipt {
  /** Nombre del comercio (primera línea con letras de la cabecera), o null. */
  merchant: string | null;
  /** Total del tique en céntimos, o null si no se encontró con seguridad. */
  totalCents: Cents | null;
  /** Fecha ISO (AAAA-MM-DD), o null. */
  date: string | null;
  /** Líneas de producto con su importe, en el orden del tique. */
  lines: ReceiptLine[];
}

/** Importe al final de la línea: "1,20", "12.50", "1.234,56", con € o EUR opcional. */
const AMOUNT_AT_END = /(-?\d{1,3}(?:[.\s]\d{3})*[.,]\d{2}|-?\d+[.,]\d{2})\s*(?:€|eur|euros?)?\s*[a-z]?\s*$/i;

const TOTAL_WORDS = /\b(total(?:\s+a\s+pagar|\s+compra|\s+eur|\s+€)?|importe\s+total|a\s+pagar|total\s+factura)\b/i;
/** Líneas que llevan importe pero no son productos. */
const NOT_ITEM =
  /\b(sub\s*total|subtotal|total|iva|i\.v\.a|base\s+imponible|cuota|impuesto|tax|vat|cambio|entregado|efectivo|tarjeta|visa|mastercard|pago|devoluci[oó]n|redondeo|descuento\s+total|ahorro|puntos|saldo)\b/i;

function toCents(raw: string): Cents | null {
  const s = raw.replace(/\s/g, '');
  const m = /^(-?)(\d{1,3}(?:[.]\d{3})*|\d+)[.,](\d{2})$/.exec(s);
  if (!m) return null;
  const int = Number(m[2].replace(/\./g, ''));
  const cents = int * 100 + Number(m[3]);
  if (!Number.isSafeInteger(cents)) return null;
  return m[1] === '-' ? -cents : cents;
}

function amountAtEnd(line: string): { cents: Cents; rest: string } | null {
  const m = AMOUNT_AT_END.exec(line);
  if (!m) return null;
  const cents = toCents(m[1]);
  if (cents === null) return null;
  return { cents, rest: line.slice(0, m.index).trim() };
}

/** "21/12/2026", "21-12-26", "21.12.2026", "2026-12-21". Devuelve ISO o null si no es una fecha real. */
export function findDate(text: string): string | null {
  const iso = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(text);
  const es = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(text);
  let y: number, mo: number, d: number;
  if (iso) [y, mo, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (es) {
    d = Number(es[1]);
    mo = Number(es[2]);
    y = Number(es[3].length === 2 ? `20${es[3]}` : es[3]);
  } else return null;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Limpia la descripción de una línea: quita cantidades ("2 x", "1,000 kg") y códigos. */
function cleanDescription(rest: string): string {
  return rest
    .replace(/^\d+\s*[x×*]\s*/i, '')
    .replace(/^\d+[.,]\d{1,3}\s*(?:kg|g|l)\s+/i, '')
    .replace(/\s+\d+[.,]\d{2}\s*(?:€|eur)?\s*(?:\/\s*(?:kg|ud|u|l))?$/i, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[.\-_:]+$/, '')
    .trim();
}

export function parseReceipt(text: string): ParsedReceipt {
  const raw = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  // Total: la última línea con palabra de total y un importe (los tiques repiten el total al pagar).
  let totalCents: Cents | null = null;
  let totalIndex = -1;
  raw.forEach((line, i) => {
    if (!TOTAL_WORDS.test(line) || /sub\s*total/i.test(line)) return;
    const a = amountAtEnd(line);
    if (a && a.cents > 0) {
      totalCents = a.cents;
      totalIndex = i;
    }
  });

  // Líneas de producto: antes del total, con importe al final y texto con letras.
  const end = totalIndex === -1 ? raw.length : totalIndex;
  const lines: ReceiptLine[] = [];
  for (let i = 0; i < end; i++) {
    const line = raw[i];
    if (NOT_ITEM.test(line)) continue;
    const a = amountAtEnd(line);
    if (!a || a.cents === 0) continue;
    const description = cleanDescription(a.rest);
    if (!/[a-záéíóúñü]{2,}/i.test(description)) continue;
    lines.push({ description: description.slice(0, 60), amountCents: a.cents });
  }

  // Comercio: primera línea de la cabecera con letras que no sea un dato fiscal ni una dirección numérica.
  const merchant =
    raw
      .slice(0, 5)
      .find(
        (l) =>
          /[a-záéíóúñü]{3,}/i.test(l) &&
          !/\b(cif|nif|tel|tlf|telf|c\/|calle|avda|factura|ticket|tique|fecha)\b/i.test(l) &&
          !AMOUNT_AT_END.test(l),
      )
      ?.slice(0, 60) ?? null;

  return { merchant, totalCents, date: findDate(text), lines };
}

/** Para quién es cada línea: una persona, varias o todas las del gasto (null). */
export type LineAssignment = Record<number, string | readonly string[] | null>;

/**
 * Reparto por cosas. Cada línea va entera a su persona o a partes iguales entre las suyas; las de todos y
 * la diferencia con el total (descuentos, redondeos, propinas) se reparten a partes iguales entre los
 * participantes. La suma es siempre exactamente el total. El céntimo que sobra de una línea va a quien menos
 * céntimos sueltos lleve, para que no caigan todos en la misma persona.
 */
export function itemizedSplit(
  totalCents: Cents,
  lines: readonly ReceiptLine[],
  assignment: LineAssignment,
  participants: readonly string[],
): Record<string, Cents> | null {
  if (participants.length === 0 || totalCents <= 0) return null;
  const result: Record<string, Cents> = Object.fromEntries(participants.map((p) => [p, 0]));
  const loose: Record<string, number> = Object.fromEntries(participants.map((p) => [p, 0]));
  let assigned = 0;
  lines.forEach((line, i) => {
    const to = assignment[i] ?? null;
    if (to === null) return;
    const who = participants.filter((p) => (typeof to === 'string' ? to === p : to.includes(p)));
    if (!who.length || who.length === participants.length) return;
    const members = [...who].sort((a, b) => loose[a] - loose[b]);
    const parts = splitExpense(line.amountCents, { kind: 'equal', members });
    const least = Math.min(...members.map((m) => parts[m]));
    for (const m of members) {
      result[m] += parts[m];
      if (parts[m] > least) loose[m] += 1;
    }
    assigned += line.amountCents;
  });
  const shared = totalCents - assigned;
  if (shared < 0) return null; // las líneas asignadas superan el total: el importe o una línea están mal
  if (shared > 0) {
    const parts = splitExpense(shared, {
      kind: 'equal',
      members: [...participants].sort((a, b) => loose[a] - loose[b]),
    });
    for (const p of participants) result[p] += parts[p];
  }
  return Object.values(result).some((c) => c < 0) ? null : result;
}
