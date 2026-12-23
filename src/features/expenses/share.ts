/**
 * Entregar una exportación: en la web se descarga; en el móvil se abre la hoja de compartir
 * (guardar en Archivos, mandar por email…). Nada sale del dispositivo sin que la persona lo elija.
 */
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { printHtml } from '@/lib/printHtml';

/** Entrega un archivo de texto: descarga en la web, hoja de compartir en el móvil. */
export async function shareTextFile(fileName: string, text: string, mimeType: string, uti: string): Promise<void> {
  if (Platform.OS === 'web') {
    const blob = new Blob([text], { type: `${mimeType};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType, UTI: uti });
}

export const shareCsv = (fileName: string, csv: string) =>
  shareTextFile(fileName, csv, 'text/csv', 'public.comma-separated-values-text');

export const shareJson = (fileName: string, json: string) =>
  shareTextFile(fileName, json, 'application/json', 'public.json');

export async function sharePdf(html: string): Promise<void> {
  if (Platform.OS === 'web') {
    // En la web se abre el diálogo de imprimir, con "Guardar como PDF".
    printHtml(html);
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
}
