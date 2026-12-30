/**
 * La foto de portada de un grupo. Vive solo en este dispositivo: nadie más la ve, no se sube a ningún sitio y se
 * borra al cerrar sesión, con las demás copias (`clearOfflineCache` borra todo lo que empieza así).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { useAuth } from '@/lib/auth';
import { pickPhoto } from '@/lib/pickPhoto';

/** Bastante para una pantalla de móvil y poco para el almacén del dispositivo (unos 200 KB). */
const WIDTH = 1080;

export const coverKey = (userId: string, groupId: string) => `easycounts.cache.${userId}.portada.${groupId}`;

/** Lo leído en esta sesión. `null`: se ha mirado y no hay. */
const seen = new Map<string, string | null>();
const listeners = new Set<() => void>();
const put = (key: string, uri: string | null) => {
  seen.set(key, uri);
  listeners.forEach((fn) => fn());
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

export function useCover(groupId: string | undefined) {
  const { session } = useAuth();
  const key = session && groupId ? coverKey(session.user.id, groupId) : null;
  const uri = useSyncExternalStore(
    subscribe,
    () => (key ? (seen.get(key) ?? null) : null),
    () => null,
  );
  useEffect(() => {
    if (!key) return;
    // Siempre del dispositivo: tras cerrar sesión y volver a entrar, lo borrado no reaparece.
    AsyncStorage.getItem(key).then(
      (v) => (seen.get(key) ?? null) !== v && put(key, v),
      () => undefined,
    );
  }, [key]);

  /** `false`: no se eligió ninguna. Si no se puede leer o no cabe, falla y la de antes se queda. */
  const choose = useCallback(async () => {
    if (!key) return false;
    const picked = await pickPhoto('library');
    if (!picked || picked === 'denied') return false;
    // Se vuelve a dibujar: pesa poco y no arrastra ni el sitio ni el móvil con que se hizo.
    const image = await ImageManipulator.manipulate(picked.uri).resize({ width: WIDTH }).renderAsync();
    const { base64 } = await image.saveAsync({ base64: true, compress: 0.7, format: SaveFormat.JPEG });
    const next = `data:image/jpeg;base64,${base64}`;
    await AsyncStorage.setItem(key, next);
    put(key, next);
    return true;
  }, [key]);

  const remove = useCallback(async () => {
    if (!key) return;
    await AsyncStorage.removeItem(key);
    put(key, null);
  }, [key]);

  return { uri, choose, remove };
}
