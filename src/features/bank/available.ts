/**
 * ¿Hay un banco de verdad que conectar? Mientras no haya proveedor, no se pregunta por el banco al empezar y el pase
 * no lo anuncia (Sergio, 28/12/2026). Con `true` vuelve todo.
 */
export const BANK_READY: boolean = false;

/**
 * «Movimientos» con datos de ejemplo mientras no hay banco. Lo pidió Sergio el 28/12/2026, después de ocultarla.
 * Nada de lo que se hace ahí llega al servidor ni a un grupo real (`share.ts`). Se entra por la puerta de Actividad (Sergio,
 * 29/12). Con `false` se vuelve a ocultar.
 */
export const MOVEMENTS_SAMPLE: boolean = true;

export const SHOW_MOVEMENTS: boolean = BANK_READY || MOVEMENTS_SAMPLE;
