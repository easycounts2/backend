/** Lo personal por días, para el calendario. Es solo de quien mira: no va en nada que se comparta desde un grupo. */
import { isoDate } from '@/features/expenses/rules';

import { itemsBetween } from './rules';
import type { Item, PersonalData } from './types';

export { loadPersonal, PERSONAL_KEY } from './api';

export interface PersonalDay {
  /** Empieza por «personal:»: no choca con el id de un gasto ni de un recibo de grupo. */
  key: string;
  date: string;
  title: string;
  /** Siempre positivo; el sentido lo da `kind`. */
  cents: number;
  currency: string;
  kind: 'gasto' | 'ingreso' | 'meta';
  done: boolean;
  href: string;
}

/** Dónde se abre un gasto o ingreso propio. */
export const itemHref = (i: Pick<Item, 'entryId' | 'fixedId' | 'fixedOn'>) =>
  i.entryId ? `/finanzas/apunte?id=${i.entryId}` : `/finanzas/apunte?fijo=${i.fixedId}&dia=${i.fixedOn}`;

export function personalDays(data: PersonalData, from: string, to: string, today = isoDate()): PersonalDay[] {
  const items = itemsBetween(data, from, to, today)
    // Un fijo que esta vez no hubo no ocupa un día.
    .filter((i) => i.cents > 0)
    .map(({ key, date, title, cents, currency, kind, done, ...i }) => ({
      key: `personal:${key}`,
      date,
      title,
      cents,
      currency,
      kind,
      done,
      href: itemHref(i),
    }));
  const goals = data.goals
    .filter((g) => !g.archived && g.by_date && g.by_date >= from && g.by_date <= to)
    .map((g) => ({
      key: `personal:meta:${g.id}`,
      date: g.by_date!,
      title: g.name,
      cents: g.target_cents,
      currency: g.currency,
      kind: 'meta' as const,
      done: g.saved_cents >= g.target_cents,
      href: '/finanzas?ver=metas',
    }));
  return [...items, ...goals].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}
