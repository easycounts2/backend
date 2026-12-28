/**
 * Capa bancaria intercambiable (solo lectura): el banco de demostración, en el dispositivo, y el real, a través de la
 * función `banco` del servidor. Quién es el proveedor solo lo sabe el servidor (docs/BANCO_ENLAZAR.md).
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
  /** El permiso del servidor con el que se conectó este móvil. Solo en el banco real. */
  permit?: string;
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

/** Lo que da el banco al volver de dar permiso. Con esto se eligen las cuentas. */
export interface BankGrant {
  permit?: string;
  mode: ProviderMode;
  institutionName: string;
  accounts: BankAccount[];
  expiresAt: string;
}

export interface BankProvider {
  mode: ProviderMode;
  /** Movimientos de las cuentas elegidas desde una fecha. `fresh` = lo ha pedido la persona: no vale lo ya leído. */
  fetchTransactions(accountIds: readonly string[], since: string, fresh?: boolean): Promise<BankTransaction[]>;
  /** Retira el acceso. Falso si se ha borrado aquí pero no se ha podido confirmar con el banco. */
  revoke(): Promise<boolean>;
}
