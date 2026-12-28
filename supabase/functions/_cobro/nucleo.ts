/**
 * Lo que decide si un aviso de cobro es de verdad, sin nada de Deno ni de red para poder probarlo
 * (src/features/billing/__tests__/cobro.test.ts).
 */

/**
 * ¿Trae la clave acordada? Sin clave configurada no entra nadie: comparar contra una variable vacía daba por
 * bueno a quien enviara literalmente «Bearer undefined».
 */
export function autorizado(cabecera: string | null, clave: string | undefined): boolean {
  if (!clave || clave.length < 24 || !cabecera) return false;
  const esperada = `Bearer ${clave}`;
  // Sin salir antes de tiempo: lo que tarda no dice cuántas letras coinciden.
  let distinto = cabecera.length ^ esperada.length;
  for (let i = 0; i < esperada.length; i++) distinto |= (cabecera.charCodeAt(i) || 0) ^ esperada.charCodeAt(i);
  return distinto === 0;
}

const PAGADO = new Set(['INITIAL_PURCHASE', 'RENEWAL', 'PRODUCT_CHANGE', 'UNCANCELLATION']);

/** Lo que se usa del aviso de RevenueCat. Viene de fuera: puede faltar todo. */
export interface AvisoTienda {
  type?: string;
  environment?: string;
  app_user_id?: string;
  product_id?: string;
  expiration_at_ms?: number | null;
  subscriber_attributes?: { group_id?: { value?: string } };
}

export interface Compra {
  p_group: string;
  p_user: string | null;
  p_until: string;
  p_source: 'store' | 'stripe';
  p_product: string;
}

/**
 * La compra que hay que apuntar, o null si el aviso no da derecho a nada. Las compras de prueba de las tiendas no
 * cuestan dinero y llegan por el mismo sitio: solo valen si se pide a propósito.
 */
export function compraDeTienda(e: AvisoTienda | null | undefined, conPruebas = false): Compra | null {
  if (!e?.type || !PAGADO.has(e.type)) return null;
  if (e.environment !== 'PRODUCTION' && !conPruebas) return null;
  const grupo = e.subscriber_attributes?.group_id?.value;
  if (!grupo || !e.expiration_at_ms) return null;
  return {
    p_group: grupo,
    p_user: e.app_user_id ?? null,
    p_until: new Date(e.expiration_at_ms).toISOString(),
    p_source: 'store',
    p_product: e.product_id ?? 'store',
  };
}
