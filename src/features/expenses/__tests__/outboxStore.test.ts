import type { SaveExpenseInput } from '../api';
import { deleteExpense, deleteRecurring, getExpense } from '../api';
import * as store from '../outboxStore';
import { undoSaved } from '../undo';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
const mockSave = jest.fn();
jest.mock('../api', () => ({
  saveExpense: (i: unknown) => mockSave(i),
  expenseErrorMessage: () => 'rechazado',
  deleteExpense: jest.fn(),
  deleteRecurring: jest.fn(),
  getExpense: jest.fn(),
}));

const input = (k: string) => ({ groupId: 'g', description: k, clientKey: k }) as unknown as SaveExpenseInput;
const keys = () => store.state.items.map((x) => x.clientKey);

/** Un envío que se queda a medias hasta que la prueba lo termina. */
function hold() {
  let end!: (e?: Error) => void;
  mockSave.mockImplementationOnce(() => new Promise<void>((ok, ko) => (end = (e) => (e ? ko(e) : ok()))));
  return (e?: Error) => end(e);
}

describe('bandeja sin conexión: lo que pasa mientras se envía', () => {
  beforeEach(async () => {
    mockSave.mockReset().mockResolvedValue('id');
    await store.clearOutbox('u');
  });

  it('un gasto guardado durante un envío no se pierde', async () => {
    await store.queueExpense('u', input('k1'));
    const end = hold();
    const sending = store.flushPending();
    await store.queueExpense('u', input('k2'));
    end();
    await sending;
    expect(keys()).toEqual(['k2']);
  });

  it('deshacer mientras se envía no dice «deshecho» si el gasto llegó', async () => {
    await store.queueExpense('u', input('k1'));
    const end = hold();
    const sending = store.flushPending();
    const undo = undoSaved({ queued: 'k1' }).then(
      () => 'deshecho',
      () => 'ya enviado',
    );
    end();
    await sending;
    expect(await undo).toBe('ya enviado');
  });

  it('deshacer mientras se envía lo quita si el envío falla por la red', async () => {
    await store.queueExpense('u', input('k1'));
    const end = hold();
    const sending = store.flushPending();
    const undo = undoSaved({ queued: 'k1' });
    end(new Error('Network request failed'));
    await sending;
    await undo;
    expect(keys()).toEqual([]);
  });

  it('salir de la cuenta durante un envío no deja nada en el móvil', async () => {
    await store.queueExpense('u', input('k1'));
    const end = hold();
    const sending = store.flushPending();
    await store.clearOutbox('u');
    end(new Error('Network request failed'));
    await sending;
    expect(store.state).toEqual({ userId: null, items: [] });
    expect(await store.pendingCount('u')).toBe(0);
  });
});

it('deshacer un gasto que se repite para primero la repetición', async () => {
  const order: string[] = [];
  jest.mocked(getExpense).mockResolvedValue({ recurring_id: 'r1' } as never);
  jest.mocked(deleteRecurring).mockImplementation(async (id) => void order.push(`repetición ${id}`));
  jest.mocked(deleteExpense).mockImplementation(async (id) => void order.push(`gasto ${id}`));
  await undoSaved({ id: 'e1', repeats: true });
  expect(order).toEqual(['repetición r1', 'gasto e1']);
});
