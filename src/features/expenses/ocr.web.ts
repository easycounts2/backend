/**
 * Lectura de texto de un recibo en la web, dentro del navegador con tesseract.js (WebAssembly).
 *
 * La imagen no sale del dispositivo. Lo único que se descarga, la primera vez que se usa, es el
 * motor y el modelo de idioma (unos MB), desde esta misma web: los deja en /ocr
 * scripts/tras-exportar.mjs, así ningún tercero sabe quién lee un recibo.
 * Se carga bajo demanda para no engordar la web de quien nunca lee un recibo.
 */
export function ocrAvailable(): boolean {
  return typeof window !== 'undefined' && typeof WebAssembly !== 'undefined';
}

const OCR = () => new URL('/ocr', window.location.origin).href;

export async function readReceiptText(uri: string): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const base = OCR();
  const worker = await createWorker(['spa', 'eng'], 1, {
    workerPath: `${base}/worker.min.js`,
    corePath: base,
    langPath: base,
    workerBlobURL: false,
  });
  try {
    const { data } = await worker.recognize(uri);
    return data.text;
  } finally {
    await worker.terminate();
  }
}
