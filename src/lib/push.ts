/**
 * Avisos push en este dispositivo. Solo se pide permiso cuando la persona lo activa en Ajustes,
 * nunca al abrir la app. El token se guarda en Supabase (nadie lo lee por la API) y se borra al
 * desactivar o cerrar sesión. En web no hay push.
 *
 * Necesita un proyecto EAS (extra.eas.projectId, lo escribe `eas init`) y, para iOS, la clave
 * APNs de la cuenta de Apple Developer; para Android, el proyecto de Firebase (FCM).
 */
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { secureStorage } from './secureStorage';
import { supabase } from './supabase';

const KEY = 'easycounts.push.token';

export type PushResult = 'on' | 'off' | 'denied' | 'unavailable' | 'error';

export function pushSupported() {
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

export function easProjectId(): string | null {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? null;
}

if (pushSupported()) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export async function enablePush(): Promise<PushResult> {
  const projectId = easProjectId();
  if (!pushSupported() || !projectId || !supabase) return 'unavailable';
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'easycounts',
        importance: AndroidImportance.DEFAULT,
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return 'denied';
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc('guardar_token_push', { p_token: token, p_platform: Platform.OS });
    if (error) return 'error';
    await secureStorage.setItem(KEY, token);
    return 'on';
  } catch {
    return 'error';
  }
}

/** Desactiva en este dispositivo (también al cerrar sesión). Nunca falla hacia fuera. */
export async function disablePush(): Promise<void> {
  const token = await secureStorage.getItem(KEY).catch(() => null);
  if (!token) return;
  await supabase?.rpc('borrar_token_push', { p_token: token }).then(
    () => undefined,
    () => undefined,
  );
  await secureStorage.removeItem(KEY).catch(() => undefined);
}

export function usePush() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    void secureStorage.getItem(KEY).then(
      (v) => setEnabled(Boolean(v)),
      () => setEnabled(false),
    );
  }, []);
  const set = useCallback(async (value: boolean): Promise<PushResult> => {
    if (!value) {
      await disablePush();
      setEnabled(false);
      return 'off';
    }
    const result = await enablePush();
    setEnabled(result === 'on');
    return result;
  }, []);
  return { supported: pushSupported(), enabled, set };
}
