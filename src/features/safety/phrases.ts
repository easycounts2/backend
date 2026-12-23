import { lang } from '@/i18n';

/**
 * Lo único que se puede decir en un grupo «sin mensajes». El servidor admite estas frases y ninguna más
 * (private.neutral_phrases); una prueba comprueba que las dos listas son la misma.
 */
export const PHRASES = {
  es: {
    reason: [
      'No estaba acordado',
      'El importe no es correcto',
      'Falta el recibo',
      'Ya está pagado',
      'No me corresponde',
      'Está repetido',
      'Apuntado por error',
    ],
    ask: ['¿Puedes añadir el recibo?', '¿De qué fecha es?', '¿A qué corresponde?'],
    answer: ['Recibo añadido', 'Datos corregidos', 'Los datos son correctos'],
  },
  en: {
    reason: [
      'It was not agreed',
      'The amount is not correct',
      'The receipt is missing',
      'It is already paid',
      'It is not mine to pay',
      'It is a duplicate',
      'Added by mistake',
    ],
    ask: ['Can you add the receipt?', 'What date is it from?', 'What is it for?'],
    answer: ['Receipt added', 'Details corrected', 'The details are correct'],
  },
} as const;

export type PhraseKind = keyof (typeof PHRASES)['es'];

export const phrases = (kind: PhraseKind): readonly string[] => PHRASES[lang][kind];
