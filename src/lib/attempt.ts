/**
 * Clave de cliente de una operación que mueve dinero. Mismo contenido, misma clave: si la respuesta se pierde y la
 * persona vuelve atrás, revisa y confirma otra vez, el servidor reconoce la operación y no la apunta dos veces.
 */
export interface Attempt {
  fingerprint: string;
  key: string;
}

export function attemptFor(previous: Attempt | null, content: unknown, newKey: () => string): Attempt {
  const fingerprint = JSON.stringify(content);
  return previous?.fingerprint === fingerprint ? previous : { fingerprint, key: newKey() };
}
