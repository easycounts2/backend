import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

/**
 * Abre una dirección que hay que pedir antes al servidor. Safari bloquea las pestañas que se abren tras una
 * espera, así que en la web la pestaña se abre en el mismo toque y se lleva a su sitio cuando llega la dirección.
 */
export async function openLater(getUrl: () => Promise<string>): Promise<void> {
  if (Platform.OS !== 'web') return void (await Linking.openURL(await getUrl()));
  const tab = window.open('', '_blank');
  try {
    const url = await getUrl();
    // Sin pestaña (bloqueada, o la web instalada en el móvil), se abre aquí mismo; con «atrás» se vuelve.
    if (!tab) return window.location.assign(url);
    tab.opener = null;
    tab.location.replace(url);
  } catch (e) {
    tab?.close();
    throw e;
  }
}
