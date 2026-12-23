import photos from './fotos.json';
import { photoKind, stripPhoto } from '../photoPrivacy';
import { HeicError, preparePhoto } from '../preparePhoto';

/** Fotos de 24×16 hechas a propósito, con ubicación, marca del móvil, comentarios y datos tras el final. */
const bytes = (b64: string) => Uint8Array.from(Buffer.from(b64, 'base64'));
const has = (b: Uint8Array, s: string) => Buffer.from(b).includes(s);

describe.each(Object.entries(photos))('%s', (kind, b64) => {
  const dirty = bytes(b64);
  const clean = stripPhoto(dirty);

  it('quita ubicación, móvil, comentarios y lo que haya tras el final', () => {
    expect(photoKind(dirty)).toBe(kind);
    expect(has(dirty, 'MarcaSecreta')).toBe(true);
    expect(has(clean, 'MarcaSecreta')).toBe(false);
    expect(photoKind(clean)).toBe(kind);
    expect(clean.length).toBeLessThan(dirty.length);
  });

  it('limpiar dos veces da lo mismo', () => {
    expect(Buffer.from(stripPhoto(clean)).equals(Buffer.from(clean))).toBe(true);
  });
});

it('una foto JPEG conserva hacia dónde está girada', () => {
  const clean = stripPhoto(bytes(photos.jpeg));
  const at = Buffer.from(clean).indexOf(Buffer.from([0x01, 0x12, 0x00, 0x03]));
  expect(clean[at + 9]).toBe(6);
});

it('una foto dañada no se sube con lo que lleve dentro', async () => {
  const cut = bytes(photos.jpeg).slice(0, 60);
  await expect(preparePhoto(cut.buffer, 'image/jpeg')).rejects.toThrow();
});

it('HEIC que no se puede convertir se rechaza; un PDF pasa igual', async () => {
  const heic = new Uint8Array([0, 0, 0, 24, ...Buffer.from('ftypheic'), 0, 0, 0, 0]);
  await expect(preparePhoto(heic.buffer, 'image/heic')).rejects.toBeInstanceOf(HeicError);
  const pdf = Uint8Array.from(Buffer.from('%PDF-1.4 hola'));
  await expect(preparePhoto(pdf.buffer, 'application/pdf')).resolves.toEqual({
    body: pdf.buffer,
    mime: 'application/pdf',
  });
});

it('el tipo sale del contenido, no de lo que diga el archivo', async () => {
  const r = await preparePhoto(bytes(photos.png).buffer as ArrayBuffer, 'image/jpeg');
  expect(r.mime).toBe('image/png');
});
