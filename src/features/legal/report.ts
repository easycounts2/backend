/**
 * Informe legal en HTML (para imprimir o guardar como PDF) y utilidades del acceso para mediador.
 * Funciones puras: reciben el contenido ya generado por el servidor.
 */
import { formatCents } from '@/domain';
import { categoryLabel } from '@/features/expenses/categories';
import { escapeHtml } from '@/features/expenses/export';
import { formatDateEs } from '@/features/expenses/rules';
import { lang, t } from '@/i18n';
import { env } from '@/lib/env';

import type { GrantState, LegalContent, MediatorGrant } from './types';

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
      return `<tr${e.deleted_at ? ' class="del"' : ''}><td>${dateOf(e.spent_at)}</td><td><b>${esc(e.description)}</b>${
        e.child ? `<br><span class="muted">${esc(L.child(e.child))}</span>` : ''
      }${e.note ? `<br><span class="muted">${esc(e.note)}</span>` : ''}</td><td>${esc(categoryLabel(e.category))}</td><td>${e.payers
        .map((p) => `${esc(p.name)} ${money(p.amount_cents)}`)
        .join(
          '<br>',
        )}</td><td>${e.shares.map((p) => `${esc(p.name)} ${money(p.amount_cents)}`).join('<br>')}</td><td>${status}${
        e.has_receipt ? `<br><span class="muted">${esc(L.receipt)}</span>` : ''
      }</td><td class="n">${money(e.amount_cents)}</td></tr>${
        decisions || messages
          ? `<tr class="sub"><td></td><td colspan="6">${decisions}${decisions && messages ? '<br>' : ''}${messages}</td></tr>`
          : ''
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
        }</li>`,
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
.hash{font-family:monospace;font-size:10px;word-break:break-all;background:#F1F2EE;padding:8px;border-radius:6px}
</style></head><body>
<h1>${esc(L.title)}: ${esc(c.group.name)}</h1>
<p class="muted">${esc(L.period(dateOf(c.period.from), dateOf(c.period.to)))} · ${esc(L.generated(dateOf(c.generated_at)))}</p>
${c.access ? `<p><b>${esc(L.mediatorView(c.access.label, dateOf(c.access.expires_at)))}</b></p>` : ''}
<p>${esc(L.summary(formatCents(totals.accepted, cur), totals.expenses, totals.deleted, totals.rejected, totals.disputed))}</p>
<h2>${esc(L.members)}</h2><ul>${members}</ul>
<h2>${esc(L.expenses)}</h2>
<table><tr><th>${esc(L.cols.date)}</th><th>${esc(L.cols.description)}</th><th>${esc(L.cols.category)}</th><th>${esc(L.cols.paid)}</th><th>${esc(L.cols.share)}</th><th>${esc(L.cols.status)}</th><th class="n">${esc(L.cols.amount)}</th></tr>${expenseRows}</table>
${settlementRows ? `<h2>${esc(L.settlements)}</h2><table><tr><th>${esc(L.cols.date)}</th><th>${esc(L.cols.who)}</th><th>${esc(L.cols.method)}</th><th>${esc(L.cols.status)}</th><th class="n">${esc(L.cols.amount)}</th></tr>${settlementRows}</table>` : ''}
<h2>${esc(L.balances)}</h2><ul>${balances}</ul>
<h2>${esc(L.integrity)}</h2>
<p>${esc(L.integrityBody)}</p>
${hash ? `<p class="hash">SHA-256: ${esc(hash)}</p>` : ''}
</body></html>`;
}
