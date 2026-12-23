import * as Clipboard from 'expo-clipboard';
import { Share } from 'react-native';

import { shareOrCopy } from '../shareText';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

describe('compartir el resumen como texto', () => {
  const share = jest.spyOn(Share, 'share');
  beforeEach(() => jest.clearAllMocks());

  it('usa el menú del sistema y no toca el portapapeles', async () => {
    share.mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    expect(await shareOrCopy('hola')).toBe('shared');
    expect(Clipboard.setStringAsync).not.toHaveBeenCalled();
  });
  it('cerrar el menú no es un fallo', async () => {
    share.mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' }));
    expect(await shareOrCopy('hola')).toBe('dismissed');
    expect(Clipboard.setStringAsync).not.toHaveBeenCalled();
  });
  it('sin menú de compartir, copia el texto', async () => {
    share.mockRejectedValue(new Error('Share is not supported in this browser'));
    expect(await shareOrCopy('hola')).toBe('copied');
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('hola');
  });
});
