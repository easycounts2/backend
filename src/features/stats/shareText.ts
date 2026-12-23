import * as Clipboard from 'expo-clipboard';
import { Share } from 'react-native';

/** Abre el menú de compartir. Si el navegador no lo tiene o lo impide, copia el texto y lo dice. */
export async function shareOrCopy(message: string): Promise<'shared' | 'dismissed' | 'copied'> {
  try {
    await Share.share({ message });
    return 'shared';
  } catch (e) {
    // Cerrar el menú no es un fallo: ni aviso ni copia.
    if ((e as Error)?.name === 'AbortError') return 'dismissed';
    await Clipboard.setStringAsync(message);
    return 'copied';
  }
}
