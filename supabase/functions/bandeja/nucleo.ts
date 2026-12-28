/**
 * Trabajador de la bandeja de salida, sin nada de Deno ni de red para poder probarlo (src/lib/__tests__/bandeja.test.ts).
 * Un encargo que falla no para a los demás y vuelve solo; el servidor decide cuándo y cuántas veces.
 */
export type Encargo = {
  id: string;
  kind: 'aviso' | 'borrar_archivo' | 'revisar_recibo';
  intento: number;
  payload: {
    text?: string;
    to?: { token: string; locale: string | null }[];
    bucket?: string;
    path?: string;
  };
};

export interface Manos {
  tomar(): Promise<Encargo[]>;
  cerrar(e: Encargo, ok: boolean, error?: string, tokensMuertos?: string[]): Promise<void>;
  /** Manda los avisos y devuelve, en el mismo orden, el código de error de cada uno (null = bien). */
  empujar(avisos: Aviso[]): Promise<(string | null)[]>;
  borrar(bucket: string, path: string): Promise<void>;
  /** Los primeros bytes de un archivo; null si ya no existe. */
  leer(bucket: string, path: string): Promise<Uint8Array | null>;
  retirarRecibo(path: string): Promise<void>;
}

export interface Aviso {
  to: string;
  title: string;
  body: string;
  data: { abrir: 'actividad' };
}

/**
 * Lo que se lee en la pantalla bloqueada, quizá delante de otra persona: ni quién, ni qué, ni cuánto.
 */
const TEXTOS: Record<string, { es: string; en: string }> = {
  decidir: { es: 'Tienes un gasto por revisar.', en: 'You have an expense to review.' },
  accepted: { es: 'Un gasto tuyo ya cuenta.', en: 'One of your expenses now counts.' },
  rejected: { es: 'Han rechazado un gasto tuyo.', en: 'One of your expenses was rejected.' },
  disputed: { es: 'Un gasto tuyo está en disputa.', en: 'One of your expenses is disputed.' },
  cobro: { es: 'Tienes un cobro por confirmar.', en: 'You have a payment to confirm.' },
  confirmado: { es: 'Han confirmado un pago tuyo.', en: 'One of your payments was confirmed.' },
  saldo: { es: 'Queda una cuenta por cerrar.', en: 'You have an account to settle.' },
  mes: { es: 'El resumen del mes está listo.', en: 'Your monthly summary is ready.' },
  entrada: { es: 'Alguien pide entrar en un grupo.', en: 'Someone is asking to join a group.' },
};

export function avisosDe(e: Encargo): Aviso[] {
  const texto = TEXTOS[e.payload.text ?? ''];
  if (!texto) return [];
  return (e.payload.to ?? []).map((d) => ({
    to: d.token,
    title: 'easycounts',
    body: d.locale?.toLowerCase().startsWith('en') ? texto.en : texto.es,
    data: { abrir: 'actividad' },
  }));
}

/**
 * El código de error de cada aviso, en el mismo orden (null = Expo lo ha recogido, no que haya llegado al móvil).
 * Expo devuelve una lista, o un solo objeto cuando se manda un único aviso.
 * https://docs.expo.dev/push-notifications/sending-notifications/
 */
export function billetes(respuesta: unknown, cuantos: number): (string | null)[] {
  type Billete = { status: string; details?: { error?: string } };
  const { data } = respuesta as { data?: Billete | Billete[] };
  const lista = Array.isArray(data) ? data : data ? [data] : [];
  return Array.from({ length: cuantos }, (_, i) =>
    lista[i]?.status === 'ok' ? null : (lista[i]?.details?.error ?? 'expo'),
  );
}

/** Qué es de verdad un archivo, por sus primeros bytes. El nombre y el tipo declarado los escribe quien lo sube. */
export function tipoReal(b: Uint8Array): 'jpeg' | 'png' | 'webp' | 'heic' | 'pdf' | null {
  const texto = (de: number, a: number) => String.fromCharCode(...b.slice(de, a));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b[0] === 0x89 && texto(1, 4) === 'PNG') return 'png';
  if (texto(0, 4) === 'RIFF' && texto(8, 12) === 'WEBP') return 'webp';
  if (texto(4, 8) === 'ftyp' && /^(heic|heix|mif1|msf1|hevc)$/.test(texto(8, 12))) return 'heic';
  if (texto(0, 5) === '%PDF-') return 'pdf';
  return null;
}

async function hacer(e: Encargo, m: Manos): Promise<string[]> {
  const { bucket, path } = e.payload;
  if (e.kind === 'aviso') {
    const avisos = avisosDe(e);
    if (!avisos.length) return [];
    const fallos = await m.empujar(avisos);
    const muertos = avisos.filter((_, i) => fallos[i] === 'DeviceNotRegistered').map((a) => a.to);
    // Si llegó a algún móvil no se repite: mejor un aviso de menos en otro que dos en el mismo.
    const otro = fallos.find((f) => f && f !== 'DeviceNotRegistered');
    if (otro && !fallos.includes(null)) throw Object.assign(new Error(otro), { muertos });
    return muertos;
  }
  if (!bucket || !path) throw new Error('encargo_incompleto');
  if (e.kind === 'borrar_archivo') await m.borrar(bucket, path);
  else {
    const bytes = await m.leer(bucket, path);
    if (bytes && !tipoReal(bytes)) {
      await m.retirarRecibo(path);
      await m.borrar(bucket, path);
    }
  }
  return [];
}

/** Código corto y sin datos: el texto de un error puede llevar una ruta o un token. */
export const codigo = (err: unknown) => {
  const s = String((err as Error)?.message ?? 'error');
  return /^[A-Za-z0-9_]{1,40}$/.test(s) ? s : 'error';
};

export async function procesar(m: Manos): Promise<{ hechos: number; fallidos: number }> {
  let hechos = 0;
  let fallidos = 0;
  for (const e of await m.tomar()) {
    try {
      const muertos = await hacer(e, m);
      await m.cerrar(e, true, undefined, muertos);
      hechos++;
    } catch (err) {
      fallidos++;
      // Si tampoco se puede cerrar, vence el plazo y lo retoma la siguiente vuelta.
      await m.cerrar(e, false, codigo(err), (err as { muertos?: string[] }).muertos).catch(() => undefined);
    }
  }
  return { hechos, fallidos };
}
