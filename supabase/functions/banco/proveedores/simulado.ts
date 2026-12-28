/**
 * Un banco de mentira para recorrer todo el camino antes de tener proveedor: permiso, vuelta, lectura y desconexión.
 * Solo existe si el secreto BANCO_SIMULADO vale «si». Nunca en producción con gente dentro: los datos son inventados.
 */
import { aCentimos, type Proveedor } from '../nucleo.ts';

const dia = (hace: number, hoy: Date) => new Date(hoy.getTime() - hace * 86400000).toISOString().slice(0, 10);

export function simulado(hoy: () => Date = () => new Date()): Proveedor {
  return {
    id: 'simulado',
    async bancos() {
      return [
        { id: 'uno', nombre: 'Banco simulado Uno' },
        { id: 'dos', nombre: 'Banco simulado Dos' },
      ];
    },
    async empezar({ estado, vuelta }) {
      return { url: `${vuelta}?${new URLSearchParams({ state: estado, code: 'permiso-simulado' })}` };
    },
    async terminar({ banco, codigo }) {
      if (codigo !== 'permiso-simulado') throw new Error('código no válido');
      return {
        sesion: `sesion-${banco}`,
        caduca: new Date(hoy().getTime() + 180 * 86400000).toISOString(),
        cuentas: [
          { id: `${banco}-nomina`, nombre: 'Cuenta nómina (simulada)', ultimos4: '1111', divisa: 'EUR' },
          { id: `${banco}-comun`, nombre: 'Cuenta común (simulada)', ultimos4: '2222', divisa: 'EUR' },
        ],
      };
    },
    async movimientos({ cuenta }) {
      const filas: [string, string, number][] = [
        ['COMPRA TARJ SUPERMERCADO SIMULADO', '-42.10', 1],
        ['RECIBO LUZ SIMULADA', '-63.5', 4],
        ['TRANSF. RECIBIDA SIMULADA', '1200.00', 9],
      ];
      return filas.map(([concepto, importe, hace]) => ({
        id: `${cuenta}-${dia(hace, hoy())}-${importe}`,
        fecha: dia(hace, hoy()),
        concepto,
        centimos: aCentimos(importe),
        divisa: 'EUR',
      }));
    },
    async revocar() {},
  };
}
