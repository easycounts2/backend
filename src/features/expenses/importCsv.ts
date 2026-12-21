/**
 * Importar gastos desde un CSV (Excel, la exportación de easycounts u otra app).
 * Columnas reconocidas por su cabecera, sin importar mayúsculas ni tildes:
 *   fecha · concepto · importe · pagó / pagado por · categoría (opcional) · tipo (opcional)
 * Todo se valida antes de guardar nada; cada fila válida se guarda como gasto pendiente de aceptar.
 */
import { parseAmount } from '@/domain';
import { t } from '@/i18n/es';

import { CATEGORY_IDS, type CategoryId } from './categories';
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

const HEADERS: Record<string, string[]> = {
  date: ['fecha', 'date', 'dia'],
  description: ['concepto', 'descripcion', 'description', 'gasto'],
  amount: ['importe', 'amount', 'cantidad', 'cost', 'coste', 'total'],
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
  return 'otros';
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
  const col = (k: string) => head.findIndex((h) => HEADERS[k].includes(h));
  const idx = {
    date: col('date'),
    description: col('description'),
    amount: col('amount'),
    payer: col('payer'),
    category: col('category'),
    type: col('type'),
  };
  if (idx.date < 0 || idx.description < 0 || idx.amount < 0 || idx.payer < 0) return { rows: [], error: e.headers };
  if (table.length - 1 > MAX_IMPORT_ROWS) return { rows: [], error: e.tooMany(MAX_IMPORT_ROWS) };

  const byName = new Map(members.map((m) => [norm(m.display_name), m.id]));
  const rows: ImportRow[] = [];
  table.slice(1).forEach((r, i) => {
    const cell = (k: keyof typeof idx) => (idx[k] >= 0 ? (r[idx[k]] ?? '').trim() : '');
    // En la exportación de easycounts hay filas de pagos y de resumen: solo se importan los gastos.
    if (idx.type >= 0 && norm(cell('type')) !== norm(t.expenses.export.columns.expense)) return;
    const date = parseDateEs(cell('date'), today) ?? (/^\d{4}-\d{2}-\d{2}$/.test(cell('date')) ? cell('date') : null);
    const amount = parseAmount(cell('amount').replace(/[€\s]/g, '').replace(/^-/, ''));
    // «Ana: 84,20» (exportación de easycounts) → «Ana»
    const payerName = cell('payer')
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
