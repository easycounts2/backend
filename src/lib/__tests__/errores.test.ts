import { describeCrash, reportCrash } from '../errores';

const mockRpc = jest.fn();
jest.mock('../supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));

const failure = (name: string, stack: string) => Object.assign(new Error('Ana debe 84,20 € a Bruno'), { name, stack });

it('describe el fallo por tipo, pantalla y sitio del código, sin el mensaje', () => {
  const web = failure(
    'TypeError',
    'TypeError: Ana debe 84,20\n    at Da (https://x.app/_expo/entry-9f.js:12:3456)\n    at b (a.js:1:2)',
  );
  expect(describeCrash(web, ['(app)', 'grupos', '[id]', 'gasto'])).toMatchObject({
    p_kind: 'TypeError',
    p_path: '/grupos/[id]/gasto',
    p_label: '12:3456',
  });
  expect(describeCrash(failure('TypeError', 'TypeError: a\nDa@https://x.app/entry.js:7:89\n'), []).p_label).toBe(
    '7:89',
  );
  expect(
    describeCrash(failure('Error', 'Error: a\n    at p (address at index.android.bundle:1:98765)'), []).p_label,
  ).toBe('1:98765');
});

it('ni el mensaje ni lo que parezca una hora se cuela como sitio del código', () => {
  const sent = JSON.stringify(
    describeCrash(failure('Error', 'Error: cena 21:30\nsin más'), ['(app)', 'grupos', '[id]']),
  );
  expect(sent).not.toMatch(/Ana|84|21:30/);
});

it('algo que no es un Error también se describe', () => {
  expect(describeCrash('texto' as never, []).p_kind).toBe('?');
  expect(describeCrash(null as never, []).p_kind).toBe('?');
});

it('avisar nunca lanza: ni sin función en el servidor ni sin red', async () => {
  mockRpc.mockReturnValueOnce(Promise.reject(new Error('sin red')));
  expect(() => reportCrash(new Error('a'), [])).not.toThrow();
  mockRpc.mockImplementationOnce(() => {
    throw new Error('roto');
  });
  expect(() => reportCrash(new Error('b'), [])).not.toThrow();
  await Promise.resolve();
  expect(mockRpc).toHaveBeenCalledTimes(2);
});
