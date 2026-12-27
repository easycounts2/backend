/**
 * El archivo de «Descargar mis datos»: un ZIP con el JSON, tu foto, los recibos que subiste y los informes que hiciste.
 * Si los recibos pesan mucho sale en varias partes, para no agotar la memoria de un móvil modesto.
 */
import { supabase } from '@/lib/supabase';
import { zip, type ZipEntry } from '@/lib/zip';
import { t } from '@/i18n';

import type { MyData } from './myData';

/** Lo que cabe en cada parte. Cada recibo pesa como mucho 10 MB. */
export const PART_BYTES = 80 * 1024 * 1024;
const AT_ONCE = 4;

export interface MyFiles {
  photo: string | null;
  receipts: { path: string; bytes: number | null }[];
  reports: { id: string; period_from: string; period_to: string; content: unknown }[];
}

type Read = (bucket: string, path: string) => Promise<Uint8Array>;
type Deliver = (fileName: string, data: Uint8Array) => Promise<void>;

const text = (s: string) => new TextEncoder().encode(s);
const extension = (path: string) => path.split('.').pop() ?? 'bin';
/** <grupo>/<gasto>/<nombre> pasa a una carpeta por gasto: el identificador es el mismo que en el JSON. */
export const receiptFile = (path: string) => `recibos/${path.split('/').slice(1).join('/')}`;

export function packageName(now: Date, part: number, last: boolean) {
  const day = now.toISOString().slice(0, 10);
  return `easycounts-mis-datos-${day}${part === 1 && last ? '' : `-parte-${part}`}.zip`;
}

/** Junta los archivos y los entrega. Devuelve cuántos no se han podido leer, que también se dicen dentro. */
export async function deliverMyData(
  data: MyData,
  files: MyFiles,
  read: Read,
  deliver: Deliver,
  now = new Date(),
  limit = PART_BYTES,
): Promise<{ missing: number; parts: number }> {
  const missing: string[] = [];
  const take = async (bucket: string, path: string, name: string): Promise<ZipEntry | null> => {
    try {
      return { name, data: await read(bucket, path) };
    } catch {
      missing.push(name);
      return null;
    }
  };
  let part = 1;
  let entries: ZipEntry[] = [];
  let size = 0;
  for (let i = 0; i < files.receipts.length; i += AT_ONCE) {
    const batch = await Promise.all(
      files.receipts.slice(i, i + AT_ONCE).map((r) => take('receipts', r.path, receiptFile(r.path))),
    );
    for (const e of batch) {
      if (!e) continue;
      if (entries.length && size + e.data.length > limit) {
        await deliver(packageName(now, part, false), zip(entries, now));
        part += 1;
        entries = [];
        size = 0;
      }
      entries.push(e);
      size += e.data.length;
    }
  }
  if (files.photo) {
    const photo = await take('avatars', files.photo, `foto.${extension(files.photo)}`);
    if (photo) entries.push(photo);
  }
  for (const r of files.reports)
    entries.push({
      name: `informes/${r.period_from}_${r.period_to}_${r.id.slice(0, 8)}.json`,
      data: text(JSON.stringify(r.content, null, 2)),
    });
  const l = t.profile.myDataReadme;
  entries.unshift(
    { name: l.file, data: text([l.intro, ...(missing.length ? [l.missing, ...missing] : [])].join('\n')) },
    { name: 'mis-datos.json', data: text(JSON.stringify({ ...data, files_not_included: missing }, null, 2)) },
  );
  await deliver(packageName(now, part, true), zip(entries, now));
  return { missing: missing.length, parts: part };
}

/** Lee un archivo tuyo con tu sesión. Por enlace firmado: en el móvil, el cuerpo de `download` no da los bytes. */
export async function readMyFile(bucket: string, path: string): Promise<Uint8Array> {
  const { data, error } = await supabase!.storage.from(bucket).createSignedUrl(path, 600);
  if (error) throw error;
  const res = await fetch(data.signedUrl);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}
