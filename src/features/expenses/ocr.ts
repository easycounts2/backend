/**
 * Lectura de texto de un recibo EN EL DISPOSITIVO (decisión de producto: las fotos no salen del
 * móvil para leerse). iOS usa Apple Vision y Android ML Kit, a través de expo-text-extractor.
 *
 * El módulo es nativo: en Expo Go no existe y hace falta una compilación de desarrollo (EAS).
 * Por eso se pide de forma opcional; si no está, la opción simplemente no se ofrece.
 */
import { requireOptionalNativeModule } from 'expo';

interface TextExtractor {
  isSupported: boolean;
  extractTextFromImage(uri: string): Promise<string[]>;
}

const native = requireOptionalNativeModule<TextExtractor>('ExpoTextExtractor');

export function ocrAvailable(): boolean {
  return Boolean(native?.isSupported);
}

/** Texto del recibo, una línea por renglón reconocido. */
export async function readReceiptText(uri: string): Promise<string> {
  if (!native?.isSupported) throw new Error('ocr-unavailable');
  const lines = await native.extractTextFromImage(uri.replace('file://', ''));
  return lines.join('\n');
}
