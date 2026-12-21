import type { CategoryId } from './categories';

/**
 * Categoría sugerida a partir del concepto. Explicable y sin magia:
 * 1. Lo que tú elegiste antes para esa palabra (memoria local, solo en este dispositivo).
 * 2. Una lista corta de palabras habituales (comercios y conceptos en español e inglés).
 * Nunca elige por ti: la app enseña la sugerencia y su motivo, y tú decides.
 */
export type Suggestion =
  { category: CategoryId; reason: 'memory'; word: string } | { category: CategoryId; reason: 'keyword'; word: string };

/** Palabra → categoría que la persona eligió (en minúsculas y sin tildes). */
export type CategoryMemory = Record<string, CategoryId>;

const KEYWORDS: Record<Exclude<CategoryId, 'otros'>, string[]> = {
  supermercado: [
    'mercadona',
    'carrefour',
    'lidl',
    'aldi',
    'dia',
    'eroski',
    'alcampo',
    'consum',
    'bonarea',
    'hipercor',
    'super',
    'supermercado',
    'compra',
    'fruteria',
    'carniceria',
    'panaderia',
    'groceries',
    'grocery',
    'tesco',
  ],
  casa: [
    'luz',
    'agua',
    'gas',
    'iberdrola',
    'endesa',
    'naturgy',
    'repsol',
    'internet',
    'fibra',
    'movistar',
    'vodafone',
    'orange',
    'digi',
    'comunidad',
    'ikea',
    'leroy',
    'limpieza',
    'electricity',
    'water',
    'wifi',
    'bills',
    'utilities',
    'household',
    'cleaning',
    'furniture',
  ],
  alquiler: ['alquiler', 'renta', 'rent', 'hipoteca', 'fianza', 'mortgage'],
  restaurantes: [
    'restaurante',
    'cena',
    'comida',
    'bar',
    'cafe',
    'cafeteria',
    'pizza',
    'burger',
    'sushi',
    'tapas',
    'glovo',
    'justeat',
    'uber eats',
    'ubereats',
    'deliveroo',
    'dinner',
    'lunch',
    'brunch',
    'menu',
    'dining',
    'restaurant',
  ],
  transporte: [
    'gasolina',
    'gasoil',
    'diesel',
    'taxi',
    'uber',
    'cabify',
    'bolt',
    'metro',
    'bus',
    'autobus',
    'renfe',
    'parking',
    'aparcamiento',
    'peaje',
    'blablacar',
    'fuel',
    'train',
    'itv',
    'plane',
    'transportation',
  ],
  viajes: [
    'hotel',
    'airbnb',
    'booking',
    'vuelo',
    'vuelos',
    'ryanair',
    'vueling',
    'iberia',
    'easyjet',
    'hostal',
    'apartamento',
    'viaje',
    'flight',
    'trip',
    'alquiler coche',
  ],
  ocio: [
    'cine',
    'netflix',
    'spotify',
    'hbo',
    'disney',
    'prime',
    'concierto',
    'entradas',
    'teatro',
    'museo',
    'gimnasio',
    'gym',
    'juego',
    'videojuego',
    'fiesta',
    'copas',
    'cinema',
    'tickets',
    'entertainment',
    'movies',
    'sports',
    'games',
  ],
  salud: [
    'farmacia',
    'medico',
    'dentista',
    'optica',
    'fisio',
    'fisioterapia',
    'seguro medico',
    'pharmacy',
    'doctor',
    'pediatra',
    'medical',
  ],
  educacion: [
    'colegio',
    'cole',
    'escuela',
    'guarderia',
    'libros',
    'material escolar',
    'matricula',
    'academia',
    'extraescolar',
    'comedor',
    'uniforme',
    'school',
    'tuition',
    'books',
    'education',
    'childcare',
  ],
  ropa: [
    'ropa',
    'zapatos',
    'zapatillas',
    'zara',
    'primark',
    'decathlon',
    'mango',
    'hm',
    'clothes',
    'shoes',
    'clothing',
  ],
  regalos: ['regalo', 'cumple', 'cumpleanos', 'boda', 'navidad', 'reyes', 'gift', 'birthday', 'gifts'],
};

export const normalizeText = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Palabras con algo de significado (3+ letras, sin números sueltos). */
export function wordsOf(description: string): string[] {
  return normalizeText(description)
    .split(' ')
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w));
}

const hasPhrase = (text: string, phrase: string) => ` ${text} `.includes(` ${phrase} `);

export function suggestCategory(description: string, memory: CategoryMemory = {}): Suggestion | null {
  const text = normalizeText(description);
  if (text.length < 3) return null;
  for (const w of wordsOf(description)) {
    const m = memory[w];
    if (m) return { category: m, reason: 'memory', word: w };
  }
  // Las frases de dos palabras primero ("uber eats" antes que "uber").
  const entries = Object.entries(KEYWORDS) as [Exclude<CategoryId, 'otros'>, string[]][];
  for (const multi of [true, false]) {
    for (const [category, words] of entries) {
      for (const k of words) {
        if (k.includes(' ') === multi && hasPhrase(text, k)) return { category, reason: 'keyword', word: k };
      }
    }
  }
  return null;
}

/** Recuerda la elección: cada palabra del concepto apunta a la categoría elegida. Máximo `cap` palabras. */
export function remember(memory: CategoryMemory, description: string, category: CategoryId, cap = 300): CategoryMemory {
  const next: CategoryMemory = { ...memory };
  for (const w of wordsOf(description)) {
    delete next[w];
    next[w] = category;
  }
  const keys = Object.keys(next);
  for (const k of keys.slice(0, Math.max(0, keys.length - cap))) delete next[k];
  return next;
}
