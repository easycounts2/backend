import type { RefObject } from 'react';
import type { ShareCardRef } from './ShareCard';

import { brand } from '@/theme/tokens';

import { CARD_FONTS, drawShareCard } from './drawShareCard';
import type { ShareCardText } from './shareCard';

/** Web: dibuja la tarjeta en un canvas (sin dependencias) y la comparte o la descarga. */
export async function shareCardImage(_ref: RefObject<ShareCardRef | null>, text: ShareCardText): Promise<boolean> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  // La negrita se carga después de arrancar: sin esperarla, la imagen saldría con otra letra.
  await Promise.all(Object.values(CARD_FONTS).map((f) => document.fonts.load(`16px ${f}`))).catch(() => undefined);
  drawShareCard(ctx, text, 1080, brand);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) return false;
  const file = new File([blob], 'easycounts.png', { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'easycounts' });
      return true;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return true;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'easycounts.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
