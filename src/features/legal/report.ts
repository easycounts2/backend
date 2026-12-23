/**
 * Informe legal en HTML (para imprimir o guardar como PDF) y utilidades del acceso para mediador.
 * Funciones puras: reciben el contenido ya generado por el servidor.
 */
import { formatCents } from '@/domain';
import { categoryLabel } from '@/features/expenses/categories';
import { centsPlain, csvCell, escapeHtml, SEP } from '@/features/expenses/export';
import { formatDateEs } from '@/features/expenses/rules';
import { lang, t } from '@/i18n';
import { env } from '@/lib/env';

import { buildVerifyUrl } from './verify';
import type { GrantState, LegalContent, LegalExpense, LegalPerson, LegalVersion, MediatorGrant } from './types';

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;

export function buildMediatorUrl(token: string, base: string = env.EXPO_PUBLIC_WEB_URL): string {
  return `${base.replace(/\/+$/, '')}/mediador/${encodeURIComponent(token)}`;
}

export const isMediatorToken = (token: string | null | undefined) => !!token && TOKEN.test(token);

export function grantState(
  g: Pick<MediatorGrant, 'activated_at' | 'expires_at' | 'revoked_at'>,
  now = new Date(),
): GrantState {
  if (g.revoked_at) return 'revoked';
  if (!g.activated_at) return 'proposed';
  return g.expires_at && new Date(g.expires_at) <= now ? 'expired' : 'active';
}

/** Personas que aún tienen que aprobar (activas, con cuenta y no observadoras). */
export function missingApprovals<
  M extends { id: string; user_id: string | null; left_at: string | null; role: string },
>(members: readonly M[], approvals: readonly { member_id: string }[]): M[] {
  const done = new Set(approvals.map((a) => a.member_id));
  return members.filter((m) => m.user_id && !m.left_at && m.role !== 'observer' && !done.has(m.id));
}

const dateOf = (iso: string | null) => (iso ? formatDateEs(iso.slice(0, 10)) : '');

/** Totales que solo cuentan gastos aceptados y no borrados (los mismos que entran en el saldo). */
export function legalTotals(c: LegalContent) {
  const live = c.expenses.filter((e) => !e.deleted_at);
  return {
    accepted: live.filter((e) => e.status === 'accepted').reduce((a, e) => a + e.amount_cents, 0),
    expenses: c.expenses.length,
    deleted: c.expenses.length - live.length,
    rejected: live.filter((e) => e.status === 'rejected').length,
    disputed: live.filter((e) => e.status === 'disputed').length,
  };
}

/** Hora del servidor, siempre en UTC y dicha: el informe se lee igual desde cualquier país. */
const stamp = (iso: string) => `${dateOf(iso)} ${new Date(iso).toISOString().slice(11, 16)} UTC`;

const CONTENT = ['amount', 'description', 'date', 'category', 'child', 'note', 'paid', 'share', 'receipt'] as const;

/** Lo que cambió en cada paso. Vacío si solo se apuntó y se decidió una vez: eso ya se ve arriba. */
export function versionLines(e: Pick<LegalExpense, 'versions'>, currency: string): string[] {
  const L = t.legalReport;
  const V = L.versions;
  const list = e.versions ?? [];
  const people = (p: LegalPerson[]) => p.map((x) => `${x.name} ${formatCents(x.amount_cents, currency)}`).join(', ');
  const facts = (v: LegalVersion): Record<(typeof CONTENT)[number], string> => ({
    amount: formatCents(v.amount_cents, currency),
    description: `«${v.description}»`,
    date: dateOf(v.spent_at),
    category: categoryLabel(v.category),
    child: v.child ?? V.nothing,
    note: v.note ? `«${v.note}»` : V.nothing,
    paid: people(v.payers),
    share: people(v.shares),
    receipt: v.has_receipt ? V.yes : V.no,
  });
  const word = (d: string | null) => L.decisions[(d ?? 'none') as keyof typeof L.decisions] ?? d ?? '';
  let relevant = false;
  const lines = list.map((v, i) => {
    const before = list[i - 1];
    const what: string[] = [];
    if (!before) what.push(`${V.created}: ${facts(v).description}, ${facts(v).amount}`);
    else {
      const [a, b] = [facts(before), facts(v)];
      for (const k of CONTENT) {
        if (a[k] === b[k]) continue;
        relevant = true;
        what.push(`${V.fields[k]}: ${a[k]} → ${b[k]}`);
      }
      for (const d of v.decisions) {
        const was = before.decisions.find((x) => x.name === d.name);
        if ((was?.decision ?? null) === d.decision) continue;
        if (was?.decision) relevant = true;
        what.push(`${d.name}: ${word(d.decision)}${d.reason ? ` («${d.reason}»)` : ''}`);
      }
      if (!before.deleted_at && v.deleted_at) what.push(V.deleted);
    }
    return what.length ? `${stamp(v.at)} · ${v.by ?? L.system} · ${what.join('; ')}` : null;
  });
  return relevant ? lines.filter((l): l is string => l !== null) : [];
}

/**
 * El informe en CSV: los mismos datos, el mismo número de registro y la misma huella que el PDF. La huella
 * es la del archivo de datos, no la de este CSV: por eso se dice de qué es.
 */
export function buildLegalCsv(c: LegalContent, hash: string): string {
  const L = t.legalReport;
  const x = t.expenses.export.columns;
  const cur = c.group.currency;
  const people = (p: LegalPerson[]) => p.map((s) => `${s.name}: ${centsPlain(s.amount_cents)}`).join(' | ');
  const rows: string[][] = [
    [L.title, c.group.name],
    [L.reports.range, dateOf(c.period.from), dateOf(c.period.to)],
    [L.issued, stamp(c.generated_at)],
    ...(c.serial ? [[L.serial, c.serial]] : []),
    [L.hashOf, hash],
    ...(c.ledger?.head ? [[L.lastLink, String(c.ledger.seq), c.ledger.head]] : []),
    [L.checkAt, buildVerifyUrl(hash)],
    ...(isOneSided(c) ? [[L.oneSided]] : []),
    ...(c.ledger && !c.ledger.intact ? [[L.ledgerBad]] : []),
    [],
    [x.date, x.type, x.description, x.category, x.amount, x.currency, x.paidBy, x.split, x.status, L.history],
  ];
  for (const e of c.expenses) {
    const decisions = e.decisions.map(
      (d) =>
        `${d.name}: ${d.decision ? (L.decisions[d.decision as keyof typeof L.decisions] ?? d.decision) : L.decisions.none}${
          d.by_silence ? ` (${L.bySilence})` : ''
        }${d.reason ? ` «${d.reason}»` : ''}${d.decided_at ? ` ${stamp(d.decided_at)}` : ''}`,
    );
    rows.push([
      dateOf(e.spent_at),
      x.expense,
      e.description,
      categoryLabel(e.category),
      centsPlain(e.amount_cents),
      cur,
      people(e.payers),
      people(e.shares),
      e.deleted_at
        ? `${L.deleted} ${dateOf(e.deleted_at)}${e.deleted_reason ? ` «${e.deleted_reason}»` : ''}`
        : t.expenses.status[e.status],
      [
        ...decisions,
        ...versionLines(e, cur),
        ...e.messages.map((m) => `${stamp(m.at)} ${m.name ?? L.system}: ${m.body}`),
      ].join(' | '),
    ]);
  }
  for (const s of c.settlements) {
    rows.push([
      dateOf(s.settled_on),
      x.payment,
      `${s.from} → ${s.to}`,
      t.expenses.settle.methods[s.method],
      centsPlain(s.amount_cents),
      cur,
      s.from,
      s.to,
      s.voided_at
        ? `${L.voided} ${dateOf(s.voided_at)}${s.void_reason ? ` «${s.void_reason}»` : ''}`
        : s.confirmed_at
          ? `${L.confirmed} ${dateOf(s.confirmed_at)}`
          : L.unconfirmed,
      s.note ?? '',
    ]);
  }
  rows.push([], [x.member, x.balance]);
  for (const [name, v] of Object.entries(c.balances_now)) rows.push([name, centsPlain(Number(v))]);
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(SEP)).join('\r\n') + '\r\n';
}

/** ¿Solo una persona con cuenta (sin contar observadoras)? Entonces nadie más ha confirmado nada. */
export const isOneSided = (c: LegalContent) =>
  c.members.filter((m) => m.has_account && m.role !== 'observer').length < 2;

export function buildLegalHtml(c: LegalContent, hash: string): string {
  const L = t.legalReport;
  const cur = c.group.currency;
  const money = (v: number) => escapeHtml(formatCents(Number(v), cur));
  const esc = (v: string | null | undefined) => escapeHtml(v ?? '');
  const totals = legalTotals(c);

  const expenseRows = c.expenses
    .map((e) => {
      const decisions = e.decisions
        .map(
          (d) =>
            `${esc(d.name)}: ${esc(d.decision ? (L.decisions[d.decision as keyof typeof L.decisions] ?? d.decision) : L.decisions.none)}${
              d.by_silence ? ` (${esc(L.bySilence)})` : ''
            }${d.reason ? ` — «${esc(d.reason)}»` : ''}${d.decided_at ? ` · ${dateOf(d.decided_at)}` : ''}`,
        )
        .join('<br>');
      const messages = e.messages.map((m) => `${dateOf(m.at)} ${esc(m.name ?? L.system)}: ${esc(m.body)}`).join('<br>');
      const status = e.deleted_at
        ? `${esc(L.deleted)} ${dateOf(e.deleted_at)}${e.deleted_reason ? ` — «${esc(e.deleted_reason)}»` : ''}`
        : esc(t.expenses.status[e.status]);
      const history = versionLines(e, cur).map(esc).join('<br>');
      const detail = [decisions, messages, history && `<b>${esc(L.history)}</b><br>${history}`]
        .filter(Boolean)
        .join('<br>');
      return `<tr${e.deleted_at ? ' class="del"' : ''}><td>${dateOf(e.spent_at)}</td><td><b>${esc(e.description)}</b>${
        e.child ? `<br><span class="muted">${esc(L.child(e.child))}</span>` : ''
      }${e.note ? `<br><span class="muted">${esc(e.note)}</span>` : ''}</td><td>${esc(categoryLabel(e.category))}</td><td>${e.payers
        .map((p) => `${esc(p.name)} ${money(p.amount_cents)}`)
        .join(
          '<br>',
        )}</td><td>${e.shares.map((p) => `${esc(p.name)} ${money(p.amount_cents)}`).join('<br>')}</td><td>${status}${
        e.has_receipt ? `<br><span class="muted">${esc(L.receipt)}</span>` : ''
      }</td><td class="n">${money(e.amount_cents)}</td></tr>${
        detail ? `<tr class="sub"><td></td><td colspan="6">${detail}</td></tr>` : ''
      }`;
    })
    .join('');
  const settlementRows = c.settlements
    .map(
      (s) =>
        `<tr><td>${dateOf(s.settled_on)}</td><td>${esc(s.from)} → ${esc(s.to)}</td><td>${esc(
          t.expenses.settle.methods[s.method],
        )}</td><td>${
          s.voided_at
            ? `${esc(L.voided)} ${dateOf(s.voided_at)}${s.void_reason ? ` — «${esc(s.void_reason)}»` : ''}`
            : s.confirmed_at
              ? `${esc(L.confirmed)} ${dateOf(s.confirmed_at)}`
              : esc(L.unconfirmed)
        }</td><td class="n">${money(s.amount_cents)}</td></tr>`,
    )
    .join('');
  const members = c.members
    .map(
      (m) =>
        `<li>${esc(m.name)} · ${esc(L.roles[m.role as keyof typeof L.roles] ?? m.role)} · ${esc(L.joined(dateOf(m.joined_at)))}${
          m.left_at ? ` · ${esc(L.left(dateOf(m.left_at)))}` : ''
        }${m.has_account ? '' : ` · <b>${esc(L.noAccountMark)}</b>`}</li>`,
    )
    .join('');
  const balances = Object.entries(c.balances_now)
    .map(([n, v]) => `<li>${esc(n)}: <b>${money(v)}</b></li>`)
    .join('');

  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><title>${esc(L.title)} · ${esc(c.group.name)}</title>
<style>
body{font-family:-apple-system,Helvetica,Arial,sans-serif;color:#14201B;margin:32px;font-size:11px}
h1{color:#1F5442;font-size:20px;margin:0 0 4px}h2{color:#1F5442;font-size:14px;margin:22px 0 8px}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:5px 4px;border-bottom:1px solid #E3E6E1;vertical-align:top}
th{font-size:10px;color:#55615B;text-transform:uppercase;letter-spacing:.04em}.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.muted{color:#55615B}.sub td{border-bottom:1px solid #E3E6E1;color:#55615B;font-size:10px}.del td{color:#8A938E}
.warn{background:#FDF1E3;padding:8px;border-radius:6px}.hash{font-family:monospace;font-size:10px;word-break:break-all;background:#F1F2EE;padding:8px;border-radius:6px}
</style></head><body>
<h1>${esc(L.title)}: ${esc(c.group.name)}</h1>
<p class="muted">${esc(L.period(dateOf(c.period.from), dateOf(c.period.to)))} · ${esc(L.generated(dateOf(c.generated_at)))}</p>
${c.access ? `<p><b>${esc(L.mediatorView(c.access.label, dateOf(c.access.expires_at)))}</b></p>` : ''}
<p>${esc(L.summary(formatCents(totals.accepted, cur), totals.expenses, totals.deleted, totals.rejected, totals.disputed))}</p>
${isOneSided(c) ? `<p class="warn">${esc(L.oneSided)}</p>` : ''}
${c.ledger && !c.ledger.intact ? `<p class="warn"><b>${esc(L.ledgerBad)}</b></p>` : ''}
<h2>${esc(L.members)}</h2><ul>${members}</ul>
<h2>${esc(L.expenses)}</h2>
<table><tr><th>${esc(L.cols.date)}</th><th>${esc(L.cols.description)}</th><th>${esc(L.cols.category)}</th><th>${esc(L.cols.paid)}</th><th>${esc(L.cols.share)}</th><th>${esc(L.cols.status)}</th><th class="n">${esc(L.cols.amount)}</th></tr>${expenseRows}</table>
${settlementRows ? `<h2>${esc(L.settlements)}</h2><table><tr><th>${esc(L.cols.date)}</th><th>${esc(L.cols.who)}</th><th>${esc(L.cols.method)}</th><th>${esc(L.cols.status)}</th><th class="n">${esc(L.cols.amount)}</th></tr>${settlementRows}</table>` : ''}
<h2>${esc(L.balances)}</h2><ul>${balances}</ul>
<h2>${esc(L.integrity)}</h2>
<p>${esc(L.integrityBody)}</p>
${c.serial ? `<p>${esc(L.serial)}: <b>${esc(c.serial)}</b></p>` : ''}
${hash ? `<p class="hash">SHA-256: ${esc(hash)}</p><p>${esc(L.checkAt)} <a href="${esc(buildVerifyUrl(hash))}">${esc(buildVerifyUrl('').replace(/^https?:\/\/|#$/g, ''))}</a></p>` : ''}
${c.ledger?.head && c.ledger.since ? `<p>${esc(L.ledger(c.ledger.seq, dateOf(c.ledger.since)))}</p><p class="hash">${esc(c.ledger.head)}</p>` : ''}
</body></html>`;
}
