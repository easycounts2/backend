/**
 * Lo que una foto cuenta sin que se vea: dónde y cuándo se hizo, con qué móvil y, a veces, una miniatura
 * de la foto sin recortar. Se quita antes de subirla, sin tocar los píxeles ni perder calidad. Solo se
 * conserva hacia dónde está girada; si no, muchas fotos de móvil saldrían tumbadas.
 */
export type PhotoKind = 'jpeg' | 'png' | 'webp' | 'heic' | 'other';

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

/** Por el contenido, no por la extensión: en la web el tipo que declara el archivo puede ser falso. */
export function photoKind(b: Uint8Array): PhotoKind {
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpeg';
  if (b[0] === 0x89 && ascii(b, 1, 3) === 'PNG') return 'png';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp';
  if (ascii(b, 4, 4) === 'ftyp' && /^(hei|hev|mif1|msf1)/.test(ascii(b, 8, 4))) return 'heic';
  return 'other';
}

function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Giro guardado en un bloque EXIF (1–8), o 1 si no lo dice o no se entiende. */
function orientation(exif: Uint8Array): number {
  const v = new DataView(exif.buffer, exif.byteOffset, exif.byteLength);
  try {
    const little = ascii(exif, 0, 2) === 'II';
    const ifd = v.getUint32(4, little);
    const count = v.getUint16(ifd, little);
    for (let i = 0; i < count; i++) {
      const at = ifd + 2 + i * 12;
      if (v.getUint16(at, little) !== 0x0112) continue;
      const o = v.getUint16(at + 8, little);
      return o >= 1 && o <= 8 ? o : 1;
    }
  } catch {
    // Bloque roto: sin giro.
  }
  return 1;
}

/** Un EXIF con el giro y nada más. */
const onlyOrientation = (o: number) =>
  Uint8Array.from([
    ...[0xff, 0xe1, 0x00, 0x22],
    ...[0x45, 0x78, 0x69, 0x66, 0x00, 0x00], // «Exif»
    ...[0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08],
    ...[0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, o, 0x00, 0x00],
    ...[0x00, 0x00, 0x00, 0x00],
  ]);

function cleanJpeg(b: Uint8Array): Uint8Array {
  const kept: Uint8Array[] = [];
  let turn = 1;
  let at = 2;
  while (at < b.length) {
    if (b[at] !== 0xff) throw new Error('jpeg');
    while (b[at + 1] === 0xff) at++;
    const marker = b[at + 1];
    // Fin de la imagen: lo que venga detrás (miniaturas, vídeo, otras fotos con su sitio) no se sube.
    if (marker === 0xd9) break;
    const size = (b[at + 2] << 8) | b[at + 3];
    let end = at + 2 + size;
    if (size < 2 || end > b.length) throw new Error('jpeg');
    const part = b.subarray(at, end);
    if (marker === 0xe1) {
      if (ascii(part, 4, 4) === 'Exif') turn = orientation(part.subarray(10));
    } else if (marker === 0xda) {
      // Los píxeles van detrás de su cabecera, hasta la siguiente marca de verdad.
      while (end < b.length && !(b[end] === 0xff && b[end + 1] !== 0 && !(b[end + 1] >= 0xd0 && b[end + 1] <= 0xd7)))
        end++;
      kept.push(b.subarray(at, end));
    } else if (
      marker < 0xe0 || // tablas y cabeceras de la imagen
      marker === 0xe0 ||
      marker === 0xee || // Adobe: cómo leer el color
      (marker === 0xe2 && ascii(part, 4, 11) === 'ICC_PROFILE')
    ) {
      kept.push(part);
    }
    at = end;
  }
  if (!kept.length) throw new Error('jpeg');
  return join([
    Uint8Array.from([0xff, 0xd8]),
    ...(turn === 1 ? [] : [onlyOrientation(turn)]),
    ...kept,
    Uint8Array.from([0xff, 0xd9]),
  ]);
}

const PNG_DROP = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);
function cleanPng(b: Uint8Array): Uint8Array {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const kept = [b.subarray(0, 8)];
  let at = 8;
  while (at + 12 <= b.length) {
    const end = at + 12 + v.getUint32(at);
    if (end > b.length) throw new Error('png');
    const type = ascii(b, at + 4, 4);
    if (!PNG_DROP.has(type)) kept.push(b.subarray(at, end));
    at = end;
    if (type === 'IEND') break;
  }
  return join(kept);
}

function cleanWebp(b: Uint8Array): Uint8Array {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const stop = Math.min(b.length, 8 + v.getUint32(4, true));
  const kept: Uint8Array[] = [];
  let at = 12;
  while (at + 8 <= stop) {
    const size = v.getUint32(at + 4, true);
    const end = Math.min(at + 8 + size + (size % 2), b.length);
    if (at + 8 + size > b.length) throw new Error('webp');
    const type = ascii(b, at, 4);
    if (type !== 'EXIF' && type !== 'XMP ') {
      const chunk = b.slice(at, end);
      // La cabecera avisa de que hay EXIF y XMP: ya no.
      if (type === 'VP8X') chunk[8] &= ~0x0c;
      kept.push(chunk);
    }
    at = end;
  }
  const body = join(kept);
  const head = b.slice(0, 12);
  new DataView(head.buffer).setUint32(4, body.length + 4, true);
  return join([head, body]);
}

/** La misma imagen sin lo que no se ve. Lo que no es una foto conocida se devuelve igual. */
export function stripPhoto(bytes: Uint8Array): Uint8Array {
  const kind = photoKind(bytes);
  if (kind === 'jpeg') return cleanJpeg(bytes);
  if (kind === 'png') return cleanPng(bytes);
  if (kind === 'webp') return cleanWebp(bytes);
  return bytes;
}
