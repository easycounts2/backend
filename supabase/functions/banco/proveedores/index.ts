/** Los proveedores que hay. Enlazar uno nuevo es escribir su archivo y añadirlo aquí: docs/BANCO_ENLAZAR.md. */
import type { Proveedor } from '../nucleo.ts';
import { simulado } from './simulado.ts';

export function buscarProveedor(id: string | null, secreto: (nombre: string) => string | undefined): Proveedor | null {
  switch (id) {
    case 'simulado':
      return secreto('BANCO_SIMULADO') === 'si' ? simulado() : null;
    default:
      return null;
  }
}
