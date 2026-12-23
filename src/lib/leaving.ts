/** Formularios que preguntan antes de salir. La salida rápida los suelta todos: no espera a nadie. */
const guards = new Set<() => void>();

export function onDropGuards(drop: () => void): () => void {
  guards.add(drop);
  return () => void guards.delete(drop);
}

export const dropGuards = () => guards.forEach((drop) => drop());
