/**
 * Capa bancaria intercambiable (solo lectura). Hoy solo existe el proveedor de demostración;
 * un proveedor AISP autorizado (Europa) o un agregador (EEUU) implementará la misma interfaz.
 * La app nunca pide claves bancarias: el consentimiento se da en la web del banco o del proveedor.
 */
export type ProviderMode = 'demo' | 'live';

export interface BankAccount {
  id: string;
  name: string;
  /** Solo los 4 últimos dígitos: nunca el IBAN completo en pantalla. */
  last4: string;
  currency: string;
}

export interface BankTransaction {
  id: string;
  accountId: string;
  /** Fecha contable (AAAA-MM-DD). */
  date: string;
  /** Concepto tal y como lo da el banco (puede llevar referencias o números de tarjeta). */
  rawConcept: string;
  /** Negativo = cargo; positivo = abono. En céntimos. */
  amountCents: number;
  currency: string;
  /** Categoría sugerida, explicable y desactivable. */
  suggestedCategory: string | null;
}

export type ConnectionStatus = 'none' | 'connected' | 'expiring' | 'expired' | 'error';

export interface BankConnection {
  mode: ProviderMode;
  institutionName: string;
  accounts: BankAccount[];
  /** Cuentas que el usuario eligió compartir con easycounts (una a una). */
  selectedAccountIds: string[];
  consentGrantedAt: string;
  /** PSD2: el consentimiento de acceso caduca a los 180 días y hay que renovarlo. */
  consentExpiresAt: string;
  lastSyncAt: string | null;
  lastError: string | null;
}

export interface BankProvider {
  mode: ProviderMode;
  institutionName: string;
  /** Cuentas que ofrece el banco tras el consentimiento (en real, tras volver de la web del banco). */
  listAccounts(): Promise<BankAccount[]>;
  /** Movimientos de las cuentas elegidas desde una fecha. */
  fetchTransactions(accountIds: readonly string[], since: string): Promise<BankTransaction[]>;
  /** Revocar el acceso en el proveedor. */
  revoke(): Promise<void>;
}
