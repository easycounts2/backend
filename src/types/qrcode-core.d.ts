/** Núcleo puro de "qrcode" (sin canvas ni Node): solo calcula la matriz de módulos. */
declare module 'qrcode/lib/core/qrcode' {
  export interface QRCodeSymbol {
    modules: { size: number; data: Uint8Array; get(row: number, col: number): number };
    version: number;
  }
  export function create(text: string, options?: { errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' }): QRCodeSymbol;
}
