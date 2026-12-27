/**
 * Proveedor de DEMOSTRACIÓN. Datos de ejemplo generados en el dispositivo, siempre marcados como demo.
 * No se conecta a ningún banco ni envía nada a ningún servidor.
 */
import { t } from '@/i18n';

import { consentExpiry } from './rules';
import type { BankAccount, BankGrant, BankProvider, BankTransaction } from './types';

const ACCOUNTS: BankAccount[] = [
  { id: 'demo-corriente', name: 'Cuenta corriente (demo)', last4: '0042', currency: 'EUR' },
  { id: 'demo-ahorro', name: 'Cuenta de ahorro (demo)', last4: '7731', currency: 'EUR' },
];

// Plantillas: [concepto del banco, céntimos (negativo = cargo), categoría sugerida, cada cuántos días]
const TEMPLATES: [string, number, string | null, number][] = [
  ['COMPRA TARJ 4532********1234 MERCADONA VALENCIA', -6345, 'supermercado', 5],
  ['RECIBO IBERDROLA CLIENTES SAU REF 2026120001', -8720, 'casa', 30],
  ['TRANSF. ALQUILER DICIEMBRE ES12 3456 7890 1234 5678', -95000, 'alquiler', 30],
  ['COMPRA TARJ 4532********1234 FARMACIA LOPEZ', -1890, 'salud', 11],
  ['COMPRA TARJ 4532********1234 DECATHLON', -4599, 'ropa', 17],
  ['BIZUM RECIBIDO DE ANA - CENA', 2350, null, 13],
  ['COMPRA TARJ 4532********1234 RESTAURANTE LA LONJA', -7840, 'restaurantes', 9],
  ['RECIBO COLEGIO SAN JOSE COMEDOR', -12500, 'educacion', 30],
  ['NOMINA EMPRESA DEMO SL', 185000, null, 30],
  ['COMPRA TARJ 4532********1234 RENFE VIAJEROS', -3260, 'transporte', 8],
];

function isoDaysAgo(days: number, today: Date): string {
  const d = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() - days));
  return d.toISOString().slice(0, 10);
}

/** Genera movimientos deterministas a partir de hoy: los mismos ids en cada sincronización. */
export function demoTransactions(today: Date = new Date(), days = 60): BankTransaction[] {
  const out: BankTransaction[] = [];
  TEMPLATES.forEach(([concept, cents, category, every], i) => {
    for (let ago = i % every; ago < days; ago += every) {
      const date = isoDaysAgo(ago, today);
      out.push({
        id: `demo-${i}-${date}`,
        accountId: i % 4 === 3 ? 'demo-ahorro' : 'demo-corriente',
        date,
        rawConcept: concept,
        amountCents: cents,
        currency: 'EUR',
        suggestedCategory: category,
      });
    }
  });
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id.localeCompare(b.id)));
}

/** El permiso de mentira: las cuentas de ejemplo, sin salir de la app. */
export function demoGrant(now: Date = new Date()): BankGrant {
  return {
    mode: 'demo',
    institutionName: t.movements.demoBank,
    accounts: ACCOUNTS,
    expiresAt: consentExpiry(now).toISOString(),
  };
}

export function createDemoProvider(today: () => Date = () => new Date()): BankProvider {
  return {
    mode: 'demo',
    async fetchTransactions(accountIds, since) {
      return demoTransactions(today()).filter((tx) => accountIds.includes(tx.accountId) && tx.date >= since);
    },
    async revoke() {
      return true;
    },
  };
}
