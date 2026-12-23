import { toJpeg } from './heic';
import { photoKind, stripPhoto } from './photoPrivacy';

/** HEIC que este navegador no sabe abrir: no se sube, porque los demás tampoco lo verían. */
export class HeicError extends Error {}

/**
 * Una foto lista para subir: sin ubicación ni datos del móvil, y en un formato que se ve en todas partes.
 * Si una foto está dañada y no se puede limpiar, falla: no se sube con lo que lleve dentro.
 */
export async function preparePhoto(body: ArrayBuffer, mime: string): Promise<{ body: ArrayBuffer; mime: string }> {
  let bytes = new Uint8Array(body);
  if (photoKind(bytes) === 'heic') {
    const jpeg = await toJpeg(body).catch(() => null);
    if (!jpeg) throw new HeicError('heic');
    bytes = new Uint8Array(jpeg);
  }
  const kind = photoKind(bytes);
  if (kind === 'other') return { body, mime };
  const clean = stripPhoto(bytes);
  return {
    body: clean.buffer.slice(clean.byteOffset, clean.byteOffset + clean.byteLength) as ArrayBuffer,
    mime: `image/${kind}`,
  };
}
