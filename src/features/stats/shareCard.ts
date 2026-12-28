import { categoryLabel } from '@/features/expenses/categories';
import { monthLabel } from '@/features/planning/format';
import { percentText, t } from '@/i18n';

import type { ShareableSummary } from './stats';
import type { YearStats } from './year';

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

/** La misma tarjeta, con un año entero. */
export function yearCardText(y: YearStats): ShareCardText {
  const c = t.stats;
  return {
    month: c.year.title(y.year),
    count: c.year.count(y.count),
    top: y.top.map((x) => `${categoryLabel(x.category)} · ${percentText(x.percent)}`),
    closing: y.squareMonths ? c.year.square(y.squareMonths) : c.card.clear,
    brand: 'easycounts',
  };
}

/** Texto alternativo para quien comparte en una red que pida descripción de la imagen. */
export function shareCardAlt(text: ShareCardText): string {
  return [text.month, text.count, ...text.top, text.closing].join('. ');
}
