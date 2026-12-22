import type { RefObject } from 'react';
import type { ShareCardRef } from './ShareCard';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';

import type { ShareCardText } from './shareCard';

/** Móvil: hace una foto de la tarjeta en pantalla y abre la hoja de compartir del sistema. */
export async function shareCardImage(ref: RefObject<ShareCardRef | null>, _text: ShareCardText): Promise<boolean> {
  if (!ref.current || !(await Sharing.isAvailableAsync())) return false;
  const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile', width: 1080, height: 1080 });
  await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
  return true;
}
