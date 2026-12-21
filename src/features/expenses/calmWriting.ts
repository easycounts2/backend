/**
 * Ayuda de redacción tranquila, sin IA y sin enviar nada a ningún sitio:
 * frases de arranque neutras y un aviso si el texto suena a reproche.
 * Es opcional: la persona puede ignorarla y escribir lo que quiera.
 */
export type CalmMode = 'reject' | 'ask' | 'dispute' | 'answer';

/** Palabras o patrones que suelen encender una discusión (en minúsculas, sin tildes). */
const HEATED = [
  'siempre',
  'nunca',
  'mentira',
  'mientes',
  'caradura',
  'jeta',
  'aprovechado',
  'aprovechada',
  'rata',
  'ridiculo',
  'vergüenza',
  'verguenza',
  'tu culpa',
  'es tu problema',
  'paga ya',
  'me debes',
  'exijo',
  'always',
  'never',
  'liar',
  'your fault',
  'you owe me',
  'pay now',
];

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export interface ToneCheck {
  /** Palabras que suenan a reproche, tal y como aparecen en la lista. */
  words: string[];
  /** Más de la mitad de las letras en mayúsculas (suena a grito). */
  shouting: boolean;
  /** Dos o más signos de exclamación seguidos. */
  exclaiming: boolean;
}

export function checkTone(text: string): ToneCheck | null {
  const n = ` ${norm(text).replace(/[^a-z0-9ñ ]+/g, ' ')} `;
  const words = HEATED.filter((w) => n.includes(` ${norm(w)} `));
  const letters = text.replace(/[^A-Za-zÁÉÍÓÚÑÜáéíóúñü]/g, '');
  const upper = letters.replace(/[^A-ZÁÉÍÓÚÑÜ]/g, '');
  const shouting = letters.length >= 8 && upper.length / letters.length > 0.5;
  const exclaiming = /[!¡]{2,}/.test(text);
  return words.length || shouting || exclaiming ? { words, shouting, exclaiming } : null;
}

/** Añade una frase de arranque sin pisar lo escrito. */
export function applyStarter(current: string, starter: string): string {
  const c = current.trim();
  if (!c) return starter;
  if (c.includes(starter)) return current;
  return `${starter} ${c}`;
}
