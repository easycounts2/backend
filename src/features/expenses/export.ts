/**
 * Exportar las cuentas de un grupo (CSV para Excel/Numbers y HTML para el PDF).
 * Funciones puras: reciben los datos ya cargados y devuelven texto.
 */
import { formatCents, localizeDecimal } from '@/domain';
import type { Group } from '@/features/groups/types';
import { lang, t } from '@/i18n';

import { categoryLabel } from './categories';
import type { Ledger } from './hooks';
import { formatDateEs, suggestedTransfers } from './rules';

// Cada Excel espera lo suyo: «;» y coma decimal en español; «,» y punto en inglés. importar lee los dos.
export const SEP = lang === 'en' ? ',' : ';';

/** Céntimos a "1234,50" o "1234.50" (sin símbolo ni miles, para hojas de cálculo). */
export function centsPlain(c: number): string {
  const sign = c < 0 ? '-' : '';
  const abs = Math.abs(c);
  return localizeDecimal(`${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`);
}

export function csvCell(v: string): string {
  // Evita fórmulas inyectadas al abrir en Excel (=, +, -, @) y escapa comillas.
  const safe = /^[=+\-@\t\r]/.test(v) && !/^-?\d+([.,]\d+)?$/.test(v) ? `'${v}` : v;
  return safe.includes(SEP) || /["\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function buildCsv(group: Pick<Group, 'name' | 'currency' | 'members'>, ledger: Ledger): string {
  const e = t.expenses.export.columns;
  const names = new Map(group.members.map((m) => [m.id, m.display_name]));
  const name = (id: string) => names.get(id) ?? '?';
  const rows: string[][] = [
    [e.date, e.type, e.description, e.category, e.amount, e.currency, e.paidBy, e.split, e.status, e.note],
  ];

  for (const x of [...ledger.expenses].sort((a, b) => a.spent_at.localeCompare(b.spent_at))) {
    rows.push([
      formatDateEs(x.spent_at),
      e.expense,
      x.description,
      categoryLabel(x.category),
      centsPlain(x.amount_cents),
      x.currency,
      x.payers.map((p) => `${name(p.member_id)}: ${centsPlain(p.amount_cents)}`).join(' | '),
      x.shares.map((s) => `${name(s.member_id)}: ${centsPlain(s.amount_cents)}`).join(' | '),
      t.expenses.status[x.status],
      x.note ?? '',
    ]);
  }
  for (const s of [...ledger.settlements].sort((a, b) => a.settled_on.localeCompare(b.settled_on))) {
    rows.push([
      formatDateEs(s.settled_on),
      e.payment,
      t.expenses.balances.pays(name(s.from_member), name(s.to_member)),
      t.expenses.settle.methods[s.method],
      centsPlain(s.amount_cents),
      group.currency,
      name(s.from_member),
      name(s.to_member),
      s.voided_at ? t.expenses.balances.voided : t.expenses.status.accepted,
      s.note ?? '',
    ]);
  }
  rows.push([]);
  rows.push([e.member, e.paid, e.owed, e.settled, e.balance]);
  for (const b of ledger.balances) {
    rows.push([
      name(b.member_id),
      centsPlain(b.paid_cents),
      centsPlain(b.owed_cents),
      centsPlain(b.settled_cents),
      centsPlain(b.net_cents),
    ]);
  }
  // BOM para que Excel abra bien los acentos.
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(SEP)).join('\r\n') + '\r\n';
}

export function escapeHtml(v: string): string {
  return v
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Informe en HTML para imprimir o guardar como PDF. Solo gastos aceptados y pagos no anulados cuentan en saldos. */
export function buildReportHtml(
  group: Pick<Group, 'name' | 'currency' | 'members'>,
  ledger: Ledger,
  generatedAt: string,
): string {
  const e = t.expenses.export;
  const c = e.columns;
  const cur = group.currency;
  const names = new Map(group.members.map((m) => [m.id, m.display_name]));
  const name = (id: string) => escapeHtml(names.get(id) ?? '?');
  const money = (v: number) => escapeHtml(formatCents(v, cur));

  const expenseRows = [...ledger.expenses]
    .sort((a, b) => a.spent_at.localeCompare(b.spent_at))
    .map(
      (x) =>
        `<tr><td>${formatDateEs(x.spent_at)}</td><td>${escapeHtml(x.description)}</td><td>${escapeHtml(
          categoryLabel(x.category),
        )}</td><td>${x.payers.map((p) => name(p.member_id)).join(', ')}</td><td>${escapeHtml(
          t.expenses.status[x.status],
        )}</td><td class="n">${money(x.amount_cents)}</td></tr>`,
    )
    .join('');
  const settlementRows = ledger.settlements
    .map(
      (s) =>
        `<tr><td>${formatDateEs(s.settled_on)}</td><td>${name(s.from_member)} → ${name(s.to_member)}</td><td>${escapeHtml(
          t.expenses.settle.methods[s.method],
        )}</td><td>${s.voided_at ? escapeHtml(t.expenses.balances.voided) : ''}</td><td class="n">${money(s.amount_cents)}</td></tr>`,
    )
    .join('');
  const balanceRows = ledger.balances
    .map(
      (b) =>
        `<tr><td>${name(b.member_id)}</td><td class="n">${money(b.paid_cents)}</td><td class="n">${money(
          b.owed_cents,
        )}</td><td class="n">${money(b.settled_cents)}</td><td class="n"><b>${money(b.net_cents)}</b></td></tr>`,
    )
    .join('');
  const transfers = suggestedTransfers(ledger.balances)
    .map((tr) => `<li>${name(tr.from)} → ${name(tr.to)}: <b>${money(tr.amount)}</b></li>`)
    .join('');

  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><title>${escapeHtml(group.name)}</title>
<style>
body{font-family:-apple-system,Helvetica,Arial,sans-serif;color:#14201B;margin:32px;font-size:12px}
h1{color:#1F5442;font-size:22px;margin:0 0 4px}h2{color:#1F5442;font-size:15px;margin:24px 0 8px}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:6px 4px;border-bottom:1px solid #E3E6E1}
th{font-size:11px;color:#55615B;text-transform:uppercase;letter-spacing:.04em}.n{text-align:right;font-variant-numeric:tabular-nums}
.muted{color:#55615B}
</style></head><body>
<h1>${escapeHtml(group.name)}</h1>
<p class="muted">${escapeHtml(e.generated(generatedAt))} · ${escapeHtml(e.onlyAccepted)}</p>
<h2>${escapeHtml(t.expenses.balances.title)}</h2>
<table><tr><th>${c.member}</th><th class="n">${c.paid}</th><th class="n">${c.owed}</th><th class="n">${c.settled}</th><th class="n">${c.balance}</th></tr>${balanceRows}</table>
${transfers ? `<h2>${escapeHtml(t.expenses.balances.suggested)}</h2><ul>${transfers}</ul>` : ''}
<h2>${escapeHtml(t.expenses.list.title)}</h2>
<table><tr><th>${c.date}</th><th>${c.description}</th><th>${c.category}</th><th>${c.paidBy}</th><th>${c.status}</th><th class="n">${c.amount}</th></tr>${expenseRows}</table>
${settlementRows ? `<h2>${escapeHtml(t.expenses.balances.history)}</h2><table><tr><th>${c.date}</th><th>${c.description}</th><th>${c.category}</th><th>${c.status}</th><th class="n">${c.amount}</th></tr>${settlementRows}</table>` : ''}
</body></html>`;
}

export function exportFileName(groupName: string, ext: 'csv' | 'pdf', date: string): string {
  const slug = groupName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  return `easycounts-${slug || 'grupo'}-${date}.${ext}`;
}
