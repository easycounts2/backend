/**
 * Un ZIP sin comprimir, sin dependencias: lo que va dentro (fotos y PDF) ya viene comprimido.
 * Formato: APPNOTE de PKWARE, método 0 y nombres en UTF-8. Hasta 4 GB, muy por encima de lo que se pide aquí.
 */
export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = TABLE[(c ^ data[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Fecha en el formato de MS-DOS que usa el ZIP: segundos de dos en dos y desde 1980. */
function dosTime(d: Date) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = (Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

export function zip(entries: readonly ZipEntry[], now = new Date()): Uint8Array {
  const { time, date } = dosTime(now);
  const files = entries.map((e) => ({ ...e, path: new TextEncoder().encode(e.name), crc: crc32(e.data) }));
  const size = files.reduce((n, f) => n + 30 + 46 + 2 * f.path.length + f.data.length, 22);
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  let at = 0;
  const u16 = (v: number) => (view.setUint16(at, v, true), (at += 2));
  const u32 = (v: number) => (view.setUint32(at, v, true), (at += 4));
  const bytes = (b: Uint8Array) => (out.set(b, at), (at += b.length));
  /** Lo que comparten la cabecera de cada archivo y su línea en el índice. 0x0800: el nombre va en UTF-8. */
  const common = (f: (typeof files)[number]) => {
    [20, 0x0800, 0, time, date].forEach(u16);
    [f.crc, f.data.length, f.data.length].forEach(u32);
    [f.path.length, 0].forEach(u16);
  };
  const offsets = files.map((f) => {
    const start = at;
    u32(0x04034b50);
    common(f);
    bytes(f.path);
    bytes(f.data);
    return start;
  });
  const index = at;
  files.forEach((f, i) => {
    u32(0x02014b50);
    u16(20);
    common(f);
    [0, 0, 0].forEach(u16);
    [0, offsets[i]!].forEach(u32);
    bytes(f.path);
  });
  const indexSize = at - index;
  u32(0x06054b50);
  [0, 0, files.length, files.length].forEach(u16);
  [indexSize, index].forEach(u32);
  u16(0);
  return out;
}
