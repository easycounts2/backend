/** Algo ha cambiado fuera de la pantalla que se mira (un «Deshacer» en el aviso de abajo): que se ponga al día. */
const watching = new Set<() => void>();

export function onRefresh(reload: () => void): () => void {
  watching.add(reload);
  return () => void watching.delete(reload);
}

export const refreshVisible = () => watching.forEach((reload) => reload());
