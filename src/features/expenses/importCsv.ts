/**
 * Importar gastos desde un CSV (Excel, la exportación de easycounts, Tricount o Splitwise).
 * Columnas reconocidas por su cabecera, sin importar mayúsculas ni tildes:
 *   fecha · concepto · importe · pagó / pagado por · categoría (opcional) · tipo (opcional)
 * Splitwise no tiene columna «pagó»: trae una columna por persona con su saldo en ese gasto; quien
 * pagó es la única con saldo positivo. Sus filas de pagos («Payment») y el total final se saltan.
 * Todo se valida antes de guardar nada; cada fila válida se guarda como gasto pendiente de aceptar.
 */
import { parseAmount } from '@/domain';
import { t } from '@/i18n';

import { CATEGORY_IDS, type CategoryId } from './categories';
import { suggestCategory } from './suggest';
import { parseDateEs } from './rules';

export interface ImportRow {
  line: number;
  date: string | null;
  description: string;
  amountCents: number | null;
  payerId: string | null;
  payerName: string;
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
  'income',
  'ingreso',
];

const HEADERS: Record<string, string[]> = {
  date: ['fecha', 'date', 'dia', 'date & time', 'fecha y hora', 'fecha & hora'],
  description: ['concepto', 'descripcion', 'description', 'gasto', 'title', 'titulo', 'what'],
  // Tricount trae el importe en la divisa del gasto y en la del tricount: se prefiere la del tricount.
  amount: [
    'amount in default currency',
    'importe en la divisa principal',
    'importe',
    'amount',
    'cantidad',
    'cost',
    'coste',
    'total',
  ],
  payer: ['pago', 'pagado por', 'pagador', 'paid by', 'quien pago'],
  category: ['categoria', 'category', 'categoria / metodo'],
  type: ['tipo', 'type'],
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

/** En Splitwise, quien pagó es la única persona con saldo positivo en la fila. Si hay varias, ninguna. */
function splitwisePayer(header: string[], row: string[], currencyCol: number): string {
  const positive = header
    .map((name, i) => ({ name: name.trim(), v: i > currencyCol ? Number((row[i] ?? '').replace(',', '.')) : NaN }))
    .filter((x) => x.v > 0);
  return positive.length === 1 ? positive[0].name : '';
}

export function buildImport(
  text: string,
  members: readonly { id: string; display_name: string }[],
  today: Date = new Date(),
): { rows: ImportRow[]; error: string | null } {
  const e = t.expenses.importCsv.errors;
  const table = parseCsv(text).filter((r) => r.some((c) => c.trim() !== ''));
  if (table.length < 2) return { rows: [], error: e.empty };
  const head = table[0].map(norm);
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
  };
  // Splitwise: Date, Description, Category, Cost, Currency y una columna por persona.
  const currencyCol = head.indexOf('currency');
  const splitwise = idx.payer < 0 && head.includes('cost') && currencyCol >= 0 && currencyCol < head.length - 1;
  if (idx.date < 0 || idx.description < 0 || idx.amount < 0 || (idx.payer < 0 && !splitwise))
    return { rows: [], error: e.headers };
  if (table.length - 1 > MAX_IMPORT_ROWS) return { rows: [], error: e.tooMany(MAX_IMPORT_ROWS) };

  const byName = new Map(members.map((m) => [norm(m.display_name), m.id]));
  const rows: ImportRow[] = [];
  table.slice(1).forEach((r, i) => {
    const cell = (k: keyof typeof idx) => (idx[k] >= 0 ? (r[idx[k]] ?? '').trim() : '');
    // En la exportación de easycounts hay filas de pagos y de resumen: solo se importan los gastos.
    if (idx.type >= 0 && NOT_EXPENSE_TYPES.includes(norm(cell('type')))) return;
    if (splitwise && (norm(cell('category')) === 'payment' || !cell('date'))) return;
    // «02/11/2026 18:32» (Tricount) → solo el día.
    const rawDate = cell('date').split(/[ T]/)[0];
    const date = parseDateEs(rawDate, today) ?? (/^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null);
    const amount = parseAmount(cell('amount').replace(/[€\s]/g, '').replace(/^-/, ''), 'es-ES');
    // «Ana: 84,20» (exportación de easycounts) → «Ana»
    const payerName = splitwise
      ? splitwisePayer(table[0], r, currencyCol)
      : cell('payer')
          .split('|')[0]
          .replace(/:\s*[\d.,]+\s*$/, '')
          .trim();
    const payerId = byName.get(norm(payerName)) ?? null;
    const description = cell('description').slice(0, 120);
    const error = !date
      ? e.date
      : !description
        ? e.description
        : !amount || amount <= 0
          ? e.amount
          : !payerId
            ? e.payer(payerName || '—')
            : null;
    rows.push({
      line: i + 2,
      date,
      description,
      amountCents: amount,
      payerId,
      payerName,
      category: categoryFrom(cell('category')),
      error,
    });
  });
  return { rows, error: rows.length === 0 ? e.empty : null };
}
