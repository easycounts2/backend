/**
 * Enlaces de invitación.
 *   https://easycounts-web.vercel.app/unirse/<token>   (lo que se comparte: abre la web o la app)
 *   easycounts://unirse/<token>                         (esquema propio de la app)
 * El token lo genera el servidor (32 caracteres, base64 apto para URL) y solo se guarda su hash.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { env } from '@/lib/env';

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;
const PENDING_KEY = 'easycounts.invitacion-pendiente';

export function buildInviteUrl(token: string, base: string = env.EXPO_PUBLIC_WEB_URL): string {
  return `${base.replace(/\/+$/, '')}/unirse/${encodeURIComponent(token)}`;
}

export const buildAppInviteUrl = (token: string) => `easycounts://unirse/${encodeURIComponent(token)}`;

/** Saca el token de un enlace (web, app o Expo Go) o de un token pegado a mano. */
export function extractInviteToken(input: string | null | undefined): string | null {
  const text = (input ?? '').trim();
  if (!text) return null;
  const match = text.match(/unirse\/([^/?#\s]+)/);
  const candidate = match ? decodeURIComponent(match[1]) : text;
  return TOKEN.test(candidate) ? candidate : null;
}

export const whatsappUrl = (message: string) => `https://wa.me/?text=${encodeURIComponent(message)}`;

/** Quien abre un enlace sin sesión lo recupera al terminar de registrarse o entrar. */
export const pendingInvite = {
  async save(token: string) {
    await AsyncStorage.setItem(PENDING_KEY, token);
  },
  /** Mira si hay una guardada sin gastarla. */
  async peek(): Promise<string | null> {
    return extractInviteToken(await AsyncStorage.getItem(PENDING_KEY));
  },
  async take(): Promise<string | null> {
    const token = await AsyncStorage.getItem(PENDING_KEY);
    if (token) await AsyncStorage.removeItem(PENDING_KEY);
    return extractInviteToken(token);
  },
  async clear() {
    await AsyncStorage.removeItem(PENDING_KEY);
  },
};
