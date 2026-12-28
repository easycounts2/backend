import { uploadReceipt } from '@/features/expenses/api';

const mockUpload = jest.fn(async (..._: unknown[]) => ({ data: { path: 'x' }, error: null }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    storage: { from: () => ({ upload: (...a: unknown[]) => mockUpload(...a) }) },
    rpc: async () => ({ data: null, error: null }),
  },
}));

it('un recibo se sube sin permiso para que el navegador guarde copia', async () => {
  const body = Uint8Array.from(Buffer.from('%PDF-1.4 inventado')).buffer;
  await uploadReceipt({ groupId: 'g', expenseId: 'e', name: 'n', body, mime: 'application/pdf' });
  // Sin esto, Supabase pone una hora: seis veces más que los 10 minutos que vale el enlace.
  expect(mockUpload.mock.calls[0][2]).toMatchObject({ cacheControl: '0' });
});
