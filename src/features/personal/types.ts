/** Finanzas personales: lo de una sola persona. Nada de esto llega a un grupo. Importes en céntimos enteros. */
export type MoneyKind = 'gasto' | 'ingreso';
export const EVERY = ['semana', 'mes', 'bimestre', 'trimestre', 'ano'] as const;
export type Every = (typeof EVERY)[number];

export interface Entry {
  id: string;
  kind: MoneyKind;
  concept: string;
  amount_cents: number;
  currency: string;
  category: string | null;
  on_date: string;
  /** Lo que fue de verdad una vez de un fijo: sustituye a esa vez. Cero, ese mes no hubo. */
  fixed_id: string | null;
  fixed_on: string | null;
}
export interface Fixed {
  id: string;
  kind: MoneyKind;
  concept: string;
  amount_cents: number;
  currency: string;
  category: string | null;
  every: Every;
  /** De aquí salen las fechas; solo cuentan entre `starts_on` y `ends_on`. */
  anchor_on: string;
  starts_on: string;
  ends_on: string | null;
}
export interface Limit {
  category: string;
  currency: string;
  amount_cents: number;
}
export interface MyGoal {
  id: string;
  name: string;
  target_cents: number;
  currency: string;
  by_date: string | null;
  archived: boolean;
  saved_cents: number;
}
/** Negativo: sacado de la meta. */
export interface Aside {
  id: string;
  goal_id: string;
  amount_cents: number;
  on_date: string;
}
export interface PersonalData {
  entries: Entry[];
  fixed: Fixed[];
  limits: Limit[];
  goals: MyGoal[];
  aside: Aside[];
}

/** Un gasto o ingreso con su día, venga de un apunte suelto o de un fijo. */
export interface Item {
  key: string;
  kind: MoneyKind;
  title: string;
  category: string | null;
  cents: number;
  currency: string;
  date: string;
  /** Ya ha llegado su día. */
  done: boolean;
  entryId: string | null;
  fixedId: string | null;
  fixedOn: string | null;
}
