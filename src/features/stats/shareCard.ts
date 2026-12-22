import { categoryLabel } from '@/features/expenses/categories';
import { monthLabel } from '@/features/planning/format';
import { percentText, t } from '@/i18n';

import type { ShareableSummary } from './stats';

/** Textos de la tarjeta para compartir. Sin importes, nombres ni conceptos, igual que el resumen en texto. */
export interface ShareCardText {
  month: string;
  count: string;
  top: string[];
  closing: string;
  brand: string;
}

export function shareCardText(sum: ShareableSummary): ShareCardText {
  const c = t.stats.card;
  return {
    month: monthLabel(sum.month),
    count: c.count(sum.count),
    top: sum.top.map((x) => `${categoryLabel(x.category)} · ${percentText(x.percent)}`),
    closing: sum.settled ? c.settled : c.clear,
    brand: 'easycounts',
  };
}

/** Texto alternativo para quien comparte en una red que pida descripción de la imagen. */
export function shareCardAlt(text: ShareCardText): string {
  return [text.month, text.count, ...text.top, text.closing].join('. ');
}
