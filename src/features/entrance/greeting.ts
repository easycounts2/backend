/**
 * Cómo se saluda. El nombre es el que la persona escribió al registrarse, sin adivinar nada:
 * corto, entero («María José»); largo, su primera palabra; vacío, solo «Hola.».
 */
const WHOLE = 12;

export function greetingName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.replace(/\s+/g, ' ').trim();
  if (!name || !/[\p{L}\p{N}]/u.test(name)) return null;
  // Un email como nombre no es un nombre.
  if (name.includes('@')) return null;
  return [...name].length <= WHOLE ? name : name.split(' ')[0];
}

/** Un nombre de una sola palabra larguísima se parte en dos líneas en vez de encogerse hasta no leerse. */
export function nameLines(name: string, perLine = 14): string[] {
  const chars = [...name];
  if (chars.length <= perLine) return [name];
  // «Ana-Guadalupe» se parte por su propio guion.
  const dash = name.indexOf('-', 2) + 1;
  if (dash && dash <= perLine && chars.length - dash <= perLine) return [name.slice(0, dash), name.slice(dash)];
  const half = Math.ceil(chars.length / 2);
  if (half <= perLine) return [`${chars.slice(0, half).join('')}-`, chars.slice(half).join('')];
  return [`${chars.slice(0, perLine).join('')}-`, `${chars.slice(perLine, perLine * 2 - 1).join('')}…`];
}
