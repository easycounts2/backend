/**
 * Acciones de cuenta contra Supabase Auth. Las pantallas solo llaman a estas funciones
 * y muestran `authErrorMessage(error)` si fallan.
 */
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { CONSENT_VERSION } from './legal';
import { supabase } from './supabase';
import { normalizeEmail } from './validation';
import { parseAuthCallback } from './deepLinks';

WebBrowser.maybeCompleteAuthSession();

/** Dirección a la que vuelven los enlaces de email y el acceso con Google/Apple. */
export function authRedirectUrl(tipo?: 'recuperar' | 'confirmar' | 'correo') {
  return Linking.createURL('auth/callback', tipo ? { queryParams: { tipo } } : undefined);
}

function client() {
  if (!supabase) throw Object.assign(new Error('not_configured'), { code: 'not_configured' });
  return supabase;
}

/** Quien llama ya ha comprobado la casilla de los 18 años (`AgeCheck`): viaja con el alta. */
export async function signUpWithEmail(input: {
  name: string;
  email: string;
  password: string;
  marketing: boolean;
  captchaToken?: string;
}) {
  const { data, error } = await client().auth.signUp({
    email: normalizeEmail(input.email),
    password: input.password,
    options: {
      emailRedirectTo: authRedirectUrl('confirmar'),
      captchaToken: input.captchaToken,
      // El trigger handle_new_user guarda nombre y consentimientos con la fecha del servidor.
      data: {
        display_name: input.name.trim(),
        consent_version: CONSENT_VERSION,
        terms_accepted: true,
        adult_confirmed: true,
        marketing_opt_in: input.marketing,
      },
    },
  });
  if (error) throw error;
  // Supabase no dice si el email ya existía (para no filtrar cuentas): devuelve un usuario sin identidades.
  if (data.user && data.user.identities?.length === 0) {
    throw Object.assign(new Error('user_already_exists'), { code: 'user_already_exists' });
  }
  return { needsConfirmation: !data.session };
}

export async function signInWithEmail(email: string, password: string, captchaToken?: string) {
  const { error } = await client().auth.signInWithPassword({
    email: normalizeEmail(email),
    password,
    options: { captchaToken },
  });
  if (error) throw error;
}

export async function resendConfirmation(email: string, captchaToken?: string) {
  const { error } = await client().auth.resend({
    type: 'signup',
    email: normalizeEmail(email),
    options: { emailRedirectTo: authRedirectUrl('confirmar'), captchaToken },
  });
  if (error) throw error;
}

export async function sendPasswordReset(email: string, captchaToken?: string) {
  const { error } = await client().auth.resetPasswordForEmail(normalizeEmail(email), {
    redirectTo: authRedirectUrl('recuperar'),
    captchaToken,
  });
  if (error) throw error;
}

export async function updatePassword(password: string) {
  const { error } = await client().auth.updateUser({ password });
  if (error) throw error;
}

/** El correo cambia al abrir los enlaces, no ahora: quien solo tiene el móvil en la mano no se queda la cuenta. */
export async function changeEmail(email: string) {
  const { error } = await client().auth.updateUser(
    { email: normalizeEmail(email) },
    { emailRedirectTo: authRedirectUrl('correo') },
  );
  if (error) throw error;
}

/** Cambia el código del enlace por una sesión. Devuelve el tipo de enlace para decidir adónde ir. */
export async function completeAuthFromUrl(url: string) {
  const params = parseAuthCallback(url);
  if (params.error) throw Object.assign(new Error(params.errorDescription ?? params.error), { code: params.error });
  if (!params.code) return { tipo: params.tipo, signedIn: false, half: Boolean(params.message) };
  const { error } = await client().auth.exchangeCodeForSession(params.code);
  if (error) throw error;
  return { tipo: params.tipo, signedIn: true, half: false };
}

/** Google (y Apple fuera de iOS): se abre el navegador del sistema y se vuelve con un código PKCE. */
async function signInWithOAuthBrowser(provider: 'google' | 'apple') {
  const redirectTo = authRedirectUrl();
  const { data, error } = await client().auth.signInWithOAuth({
    provider,
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: provider === 'google' ? { prompt: 'select_account' } : undefined,
    },
  });
  if (error) throw error;
  if (Platform.OS === 'web') {
    window.location.assign(data.url);
    return;
  }
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') throw Object.assign(new Error('cancelled'), { code: 'ERR_REQUEST_CANCELED' });
  await completeAuthFromUrl(result.url);
}

export function signInWithGoogle() {
  return signInWithOAuthBrowser('google');
}

/** En iPhone, el botón nativo de Apple (obligatorio para la App Store si hay Google). */
export async function signInWithApple() {
  if (Platform.OS !== 'ios' || !(await AppleAuthentication.isAvailableAsync())) {
    return signInWithOAuthBrowser('apple');
  }
  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
    nonce: hashedNonce,
  });
  if (!credential.identityToken) throw new Error('Apple no devolvió el token');
  const { error } = await client().auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
    nonce: rawNonce,
  });
  if (error) throw error;

  // Apple solo da el nombre la primera vez: lo guardamos en el perfil.
  const name = credential.fullName ? AppleAuthentication.formatFullName(credential.fullName, 'default').trim() : '';
  if (name) {
    const { data } = await client().auth.getUser();
    if (data.user) {
      await client().auth.updateUser({ data: { full_name: name } });
      await client()
        .from('profiles')
        .update({ display_name: name.slice(0, 60) })
        .eq('id', data.user.id);
    }
  }
}
