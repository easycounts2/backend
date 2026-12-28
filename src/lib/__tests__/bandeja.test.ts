import {
  avisosDe,
  billetes,
  codigo,
  type Encargo,
  type Manos,
  procesar,
  tipoReal,
} from '../../../supabase/functions/bandeja/nucleo';

const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const aviso = (id: string, ...tokens: string[]): Encargo => ({
  id,
  kind: 'aviso',
  intento: 1,
  payload: { text: 'decidir', to: tokens.map((token) => ({ token, locale: 'es-ES' })) },
});

/** Un servidor de mentira que apunta lo que le piden. */
function manos(encargos: Encargo[], cambios: Partial<Manos> = {}) {
  const hecho: string[] = [];
  const m: Manos = {
    tomar: async () => encargos,
    cerrar: async (e, ok, error, muertos) =>
      void hecho.push([e.id, ok ? 'bien' : `mal:${error}`, ...(muertos ?? [])].join(' ')),
    empujar: async (a) => a.map(() => null),
    borrar: async (_, path) => void hecho.push(`borra ${path}`),
    leer: async () => bytes('%PDF-1.7'),
    retirarRecibo: async (path) => void hecho.push(`retira ${path}`),
    ...cambios,
  };
  return { m, hecho };
}

describe('bandeja de salida', () => {
  it('el aviso no dice quién, qué ni cuánto, y va en el idioma de cada persona', () => {
    const [es, en] = avisosDe({
      ...aviso('1', 'a'),
      payload: {
        text: 'decidir',
        to: [
          { token: 'a', locale: 'es-ES' },
          { token: 'b', locale: 'en-GB' },
        ],
      },
    });
    expect(es).toEqual({
      to: 'a',
      title: 'easycounts',
      body: 'Tienes un gasto por revisar.',
      data: { abrir: 'actividad' },
    });
    expect(en.body).toBe('You have an expense to review.');
  });

  it('los avisos de saldo y de mes tampoco dicen con quién ni cuánto', () => {
    const texto = (text: string) =>
      avisosDe({ ...aviso('1', 'a'), payload: { text, to: [{ token: 'a', locale: 'es-ES' }] } })[0].body;
    expect(texto('saldo')).toBe('Queda una cuenta por cerrar.');
    expect(texto('mes')).toBe('El resumen del mes está listo.');
  });

  it('un encargo que falla no para a los demás', async () => {
    const { m, hecho } = manos([aviso('1', 'x'), aviso('2', 'y')], {
      empujar: async (a) => {
        if (a[0].to === 'x') throw new Error('http_500');
        return [null];
      },
    });
    expect(await procesar(m)).toEqual({ hechos: 1, fallidos: 1 });
    expect(hecho).toEqual(['1 mal:http_500', '2 bien']);
  });

  it('un móvil que ya no existe se olvida; si llegó a otro, no se repite', async () => {
    const { m, hecho } = manos([aviso('1', 'vivo', 'muerto')], {
      empujar: async () => [null, 'DeviceNotRegistered'],
    });
    await procesar(m);
    expect(hecho).toEqual(['1 bien muerto']);
  });

  it('entiende la respuesta de Expo, venga en lista o suelta', () => {
    const muerto = { status: 'error', message: '…', details: { error: 'DeviceNotRegistered' } };
    expect(billetes({ data: [{ status: 'ok', id: '1' }, muerto] }, 2)).toEqual([null, 'DeviceNotRegistered']);
    // Un solo aviso puede volver sin lista. Leerlo como fallo lo mandaría otra vez.
    expect(billetes({ data: { status: 'ok', id: '1' } }, 1)).toEqual([null]);
    expect(billetes({ data: [{ status: 'error', message: '…' }] }, 1)).toEqual(['expo']);
    expect(billetes({ errors: [{ code: 'UNAUTHORIZED' }] }, 1)).toEqual(['expo']);
  });

  it('un archivo que no es una foto ni un PDF se retira del gasto y se borra; uno bueno, no', async () => {
    const e: Encargo = {
      id: '1',
      kind: 'revisar_recibo',
      intento: 1,
      payload: { bucket: 'receipts', path: 'g/e/foto.jpg' },
    };
    const malo = manos([e], { leer: async () => bytes('<!doctype html><script>') });
    await procesar(malo.m);
    expect(malo.hecho).toEqual(['retira g/e/foto.jpg', 'borra g/e/foto.jpg', '1 bien']);
    const bueno = manos([e]);
    await procesar(bueno.m);
    expect(bueno.hecho).toEqual(['1 bien']);
  });

  it('reconoce el tipo por el contenido', () => {
    expect(tipoReal(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0))).toBe('jpeg');
    expect(tipoReal(bytes('\x89PNG\r\n'))).toBe('png');
    expect(tipoReal(bytes('RIFF....WEBP'))).toBe('webp');
    expect(tipoReal(bytes('\0\0\0\x18ftypheic'))).toBe('heic');
    expect(tipoReal(bytes('MZ\x90\0'))).toBeNull();
    expect(tipoReal(bytes('<svg onload=alert(1)>'))).toBeNull();
    expect(tipoReal(new Uint8Array())).toBeNull();
  });

  it('el error que se guarda es un código, nunca un texto con datos', () => {
    expect(codigo(new Error('http_429'))).toBe('http_429');
    expect(codigo(new Error('No se pudo enviar a ExponentPushToken[abc]'))).toBe('error');
  });
});
