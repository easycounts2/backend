/**
 * Importar gastos desde un CSV (Excel, la exportación de easycounts, Tricount o Splitwise).
 * Columnas reconocidas por su cabecera, sin importar mayúsculas ni tildes:
 *   fecha · concepto · importe · pagó / pagado por · categoría (opcional) · tipo (opcional)
 * Splitwise no tiene columna «pagó»: trae una columna por persona con su saldo en ese gasto; quien
 * pagó es la única con saldo positivo. Sus filas de pagos («Payment») y el total final se saltan.
 * Los nombres del archivo que no están en el grupo salen en `strangers`, para elegir quién es cada uno.
 * Todo se valida antes de guardar nada; cada fila válida se guarda como gasto pendiente de aceptar.
 *
 * Nada se adivina: una devolución, otra moneda o un reparto que no cuadra salen como fila con error,
 * nunca como un gasto con otra cifra. Si el archivo trae el reparto, se respeta; si no, a partes iguales.
 */
import { parseAmount, splitExpense } from '@/domain';
import { t } from '@/i18n';

import { CATEGORY_IDS, type CategoryId } from './categories';
import { suggestCategory } from './suggest';
import { parseDateEs } from './rules';
import type { ExpensePart, SplitKind } from './types';

export interface ImportRow {
  line: number;
  date: string | null;
  description: string;
  amountCents: number | null;
  payerId: string | null;
  payerName: string;
  /** Quién puso cuánto. Vacío si la fila tiene un error. */
  payers: ExpensePart[];
  /** El reparto que trae el archivo, o null si no trae ninguno (entonces, a partes iguales). */
  shares: ExpensePart[] | null;
  split: SplitKind;
  category: CategoryId | null;
  error: string | null;
}

export const MAX_IMPORT_ROWS = 500;

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Filas que no son gastos: pagos entre personas en otras apps o en la exportación de easycounts. */
const NOT_EXPENSE_TYPES = [
  'pago',
  'payment',
  'money transfer',
  'transfer',
  'transferencia',
  'reembolso',
  'reimbursement',
  'saldo',
  'balance',
];
/** Categoría que pone Splitwise a los pagos entre personas: va en el idioma de la cuenta que exporta. */
const SPLITWISE_PAYMENT = ['payment', 'pago', 'pagamento', 'paiement', 'zahlung', 'betaling', '付款'];
/** Columna del importe en Splitwise. */
const SPLITWISE_COST = ['cost', 'coste', 'costo'];
/** Dinero que vuelve (devoluciones, abonos): se enseña con su aviso, no se salta en silencio. */
const REFUND_TYPES = ['income', 'ingreso'];

/** Importe en la divisa principal de Tricount: el de la columna «Currency» puede ser otra. */
const CONVERTED = ['amount in default currency', 'importe en la divisa principal'];
/** Tricount trae una columna por persona con lo que le toca. */
const SHARE_PREFIX = /^(paid for|impacted to|pagado para) /;

const HEADERS: Record<string, string[]> = {
  date: ['fecha', 'date', 'dia', 'date & time', 'fecha y hora', 'fecha & hora'],
  description: ['concepto', 'descripcion', 'description', 'gasto', 'title', 'titulo', 'what'],
  // Tricount trae el importe en la divisa del gasto y en la del tricount: se prefiere la del tricount.
  amount: [...CONVERTED, 'importe', 'amount', 'cantidad', ...SPLITWISE_COST, 'total'],
  payer: ['pago', 'pagado por', 'pagador', 'paid by', 'quien pago'],
  category: ['categoria', 'category', 'categoria / metodo'],
  type: ['tipo', 'type'],
  currency: ['currency', 'moneda', 'divisa'],
  split: ['reparto', 'split'],
};

/** Divide el texto en filas y celdas respetando comillas. Detecta «;» o «,» por la cabecera. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function categoryFrom(v: string): CategoryId | null {
  const n = norm(v);
  if (!n) return null;
  for (const id of CATEGORY_IDS) {
    if (norm(id) === n || norm(t.expenses.categories[id]) === n) return id;
  }
  // Categorías de otras apps («Groceries», «Dining out», «Electricity»…): mismas palabras que la sugerencia.
  return suggestCategory(v)?.category ?? 'otros';
}

const SYMBOLS: Record<string, string> = { '€': 'EUR', '£': 'GBP', euro: 'EUR', euros: 'EUR' };
/** «$» vale para varias divisas: solo se acepta si la del grupo es una de ellas. */
const DOLLARS = ['USD', 'MXN', 'ARS', 'COP', 'CLP'];

/** La divisa escrita en una celda («EUR», «eur», «€», «$»), o '' si no dice ninguna. */
function currencyFrom(v: string, group: string): string {
  const n = v.trim();
  if (n === '$') return DOLLARS.includes(group) ? group : '$';
  return SYMBOLS[n.toLowerCase()] ?? n.toUpperCase();
}

/** Céntimos con signo, o null. En los archivos el signo dice algo, así que nunca se quita. */
const cents = (v: string) => parseAmount(v.replace(/[\u2212\u2013]/g, '-'), 'es-ES');

/** «Ana: 60,00 | Bruno: 24,20» (exportación de easycounts). Null si algún trozo no se entiende. */
function parseParts(v: string): { name: string; cents: number }[] | null {
  const parts = v.split('|').map((x) => /^(.*):\s*([\d.,]+)$/.exec(x.trim()));
  const read = parts.map((m) => ({ name: m?.[1].trim() ?? '', cents: m ? cents(m[2]) : null }));
  return read.every((x) => x.name && x.cents !== null) ? (read as { name: string; cents: number }[]) : null;
}

const total = (parts: readonly { cents: number }[]) => parts.reduce((a, p) => a + p.cents, 0);

export function buildImport(
  text: string,
  members: readonly { id: string; display_name: string }[],
  today: Date = new Date(),
  groupCurrency = 'EUR',
  /** Nombre del archivo → persona del grupo, elegido por quien importa («Ana García» → Ana). */
  who: Readonly<Record<string, string>> = {},
): { rows: ImportRow[]; error: string | null; strangers: string[] } {
  const e = t.expenses.importCsv.errors;
  const none = (error: string) => ({ rows: [], error, strangers: [] });
  // El número de fila se apunta antes de quitar las vacías: tiene que ser el que se ve al abrir el archivo.
  const table = parseCsv(text)
    .map((r, i) => ({ r, line: i + 1 }))
    .filter(({ r }) => r.some((c) => c.trim() !== ''));
  if (table.length < 2) return none(e.empty);
  const names = table[0].r.map((h) => h.trim());
  const head = names.map(norm);
  // La primera cabecera de la lista que exista gana (las listas van de más a menos concreta).
  const col = (k: string) => {
    for (const name of HEADERS[k]) {
      const i = head.indexOf(name);
      if (i >= 0) return i;
    }
    return -1;
  };
  const idx = {
    date: col('date'),
    description: col('description'),
    amount: col('amount'),
    payer: col('payer'),
    category: col('category'),
    type: col('type'),
    currency: col('currency'),
    split: col('split'),
  };
  // Splitwise: Date, Description, Category, Cost, Currency y una columna por persona.
  const splitwise =
    idx.payer < 0 && SPLITWISE_COST.includes(head[idx.amount]) && idx.currency >= 0 && idx.currency < head.length - 1;
  if (idx.date < 0 || idx.description < 0 || idx.amount < 0 || (idx.payer < 0 && !splitwise)) return none(e.headers);
  if (table.length - 1 > MAX_IMPORT_ROWS) return none(e.tooMany(MAX_IMPORT_ROWS));

  const converted = CONVERTED.includes(head[idx.amount]);
  const shareCols = head.flatMap((h, i) => (SHARE_PREFIX.test(h) ? [i] : []));
  const at = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
  const body = table.slice(1);
  const last = body[body.length - 1].r;
  const skipped = (r: string[]) =>
    // En la exportación de easycounts hay filas de pagos y de resumen: solo se importan los gastos.
    (idx.type >= 0 && NOT_EXPENSE_TYPES.includes(norm(at(r, idx.type)))) ||
    (splitwise &&
      (SPLITWISE_PAYMENT.includes(norm(at(r, idx.category))) ||
        // El total del final no tiene coste. Lleva fecha según la versión, y su nombre cambia con el idioma.
        !at(r, idx.date) ||
        (r === last && !at(r, idx.amount) && !at(r, idx.category))));
  const refundType = (r: string[]) => idx.type >= 0 && REFUND_TYPES.includes(norm(at(r, idx.type)));
  const expenses = body.filter(({ r }) => !skipped(r));

  // Tricount escribe los gastos en negativo y lo que vuelve en positivo; el resto, al revés. Solo se le da la vuelta
  // al signo si el archivo es de Tricount: en cualquier otro, un negativo es una devolución aunque lo sean todas.
  const tricount = converted || shareCols.length > 0;
  const flip = tricount && expenses.some(({ r }) => !refundType(r) && (cents(at(r, idx.amount)) ?? 0) < 0) ? -1 : 1;

  // La divisa del importe convertido no viene escrita: es la de las filas en que no hubo que convertir nada.
  const original = converted ? HEADERS.amount.map((h) => head.indexOf(h)).find((i) => i >= 0 && i !== idx.amount) : -1;
  const base = body.find(
    ({ r }) => at(r, idx.currency) && cents(at(r, original ?? -1)) === cents(at(r, idx.amount)) && at(r, idx.amount),
  );

  const byName = new Map<string, string | null>();
  // null = nombre repetido: no se elige por la persona.
  for (const m of members) byName.set(norm(m.display_name), byName.has(norm(m.display_name)) ? null : m.id);

  const chosen = new Map(Object.entries(who).map(([name, id]) => [norm(name), id]));
  const strangers = new Map<string, string>();

  const rows = expenses.map(({ r, line }): ImportRow => {
    const cell = (k: keyof typeof idx) => at(r, idx[k]);
    // «02/11/2026 18:32» (Tricount) → solo el día.
    const rawDate = cell('date').split(/[ T]/)[0];
    const date = parseDateEs(rawDate, today) ?? (/^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null);
    const signed = cents(cell('amount'));
    let amount = signed === null ? null : signed * flip || 0;
    if (amount !== null && refundType(r)) amount = -Math.abs(amount);
    const symbol = /[€$£]/.exec(cell('amount'))?.[0] ?? '';
    const currency = currencyFrom(
      converted ? at(base?.r ?? [], idx.currency) : cell('currency') || symbol,
      groupCurrency,
    );
    const symbolCurrency = currencyFrom(symbol, groupCurrency);

    let problem: string | null = null;
    const fail = (message: string) => {
      problem ??= message;
      return null;
    };
    const member = (name: string) => {
      const id = chosen.get(norm(name)) ?? byName.get(norm(name));
      if (!id && name) strangers.set(norm(name), name);
      return id ?? fail(id === null ? e.twoNames(name) : e.payer(name || '—'));
    };
    /** Pasa de nombres a personas del grupo y comprueba que suma el importe. Quien no pone nada, no sale. */
    const toParts = (parts: { name: string; cents: number }[], wrongSum: string): ExpensePart[] => {
      const some = parts.filter((p) => p.cents !== 0);
      const out = some.map((p) => ({ member_id: member(p.name) ?? '', amount_cents: p.cents }));
      if (total(some) !== amount || some.some((p) => p.cents < 0)) fail(wrongSum);
      const ids = out.map((x) => x.member_id).filter(Boolean);
      if (new Set(ids).size < ids.length) fail(e.samePerson);
      return out;
    };

    const description = cell('description').slice(0, 120);
    if (!date) fail(e.date);
    if (!description) fail(e.description);
    if (!amount) fail(e.amount);
    else if (amount < 0) fail(e.refund);
    if (converted && !currency) fail(e.unknownCurrency);
    for (const c of [currency, symbolCurrency]) if (c && c !== groupCurrency) fail(e.currency(c, groupCurrency));

    let payerName = '';
    let payers: ExpensePart[] = [];
    let shares: ExpensePart[] | null = null;
    if (splitwise) {
      // Cada persona trae su saldo en el gasto. Con un solo saldo positivo, esa persona lo pagó todo y su parte
      // es el resto. Con varios (o ninguno) no se sabe cuánto puso cada una.
      const nets = names.slice(idx.currency + 1).map((name, i) => {
        const v = at(r, idx.currency + 1 + i);
        return { name, cents: v ? (cents(v) ?? NaN) : 0 };
      });
      const positive = nets.filter((n) => n.cents > 0);
      if (positive.length !== 1) fail(e.whoPaid);
      else {
        payerName = positive[0].name;
        payers = toParts([{ name: payerName, cents: amount ?? 0 }], e.paidSum);
        shares = toParts(
          nets.map((n) => ({ name: n.name, cents: n === positive[0] ? (amount ?? 0) - n.cents : -n.cents })),
          e.splitSum,
        );
      }
    } else {
      const parts = parseParts(cell('payer'));
      payerName = parts ? parts.map((p) => p.name).join(', ') : cell('payer');
      payers = toParts(parts ?? [{ name: payerName, cents: amount ?? 0 }], e.paidSum);
      if (cell('split')) {
        const read = parseParts(cell('split'));
        if (read) shares = toParts(read, e.splitSum);
        else fail(e.splitSum);
      } else if (shareCols.some((i) => at(r, i))) {
        const read = shareCols.map((i) => ({
          name: names[i].replace(/^\S+ \S+ /, ''),
          cents: Math.abs(cents(at(r, i) || '0') ?? NaN),
        }));
        const before = Math.abs(cents(at(r, original ?? -1)) ?? NaN);
        // En otra divisa las partes vienen sin convertir: se reparte el importe convertido en la misma proporción.
        const scaled =
          amount && total(read) !== amount && total(read) === before
            ? Object.values(
                splitExpense(amount, {
                  kind: 'shares',
                  shares: Object.fromEntries(read.map((p, i) => [`p${i}`, p.cents])),
                }),
              )
            : null;
        shares = toParts(scaled ? read.map((p, i) => ({ ...p, cents: scaled[i] })) : read, e.splitSum);
      }
    }

    const equal =
      shares && amount && !problem && splitExpense(amount, { kind: 'equal', members: shares.map((x) => x.member_id) });
    return {
      line,
      date,
      description,
      amountCents: amount,
      payerId: payers[0]?.member_id || null,
      payerName,
      payers: problem ? [] : payers,
      shares: problem ? null : shares,
      split: !shares || (equal && shares.every((x) => equal[x.member_id] === x.amount_cents)) ? 'equal' : 'exact',
      category: categoryFrom(cell('category')),
      error: problem,
    };
  });
  return { rows, error: rows.length === 0 ? e.empty : null, strangers: [...strangers.values()] };
}
