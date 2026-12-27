/**
 * Perfil de la persona con sesión: datos, foto, consentimientos y borrar cuenta.
 * Se carga una vez al entrar en la parte privada de la app y se comparte por contexto.
 */
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useState } from 'react';

import { bankStore } from '@/features/bank/store';

import { useAuth } from './auth';
import { CONSENT_VERSION } from './legal';
import { loadWithCache } from './offlineCache';
import { preparePhoto } from './preparePhoto';
import { supabase } from './supabase';

export interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  locale: string;
  default_currency: string;
  terms_accepted_at: string | null;
  privacy_accepted_at: string | null;
  consent_version: string | null;
  marketing_opt_in: boolean;
  adult_confirmed_at: string | null;
  must_confirm_age: boolean;
}

export type ProfileChanges = Partial<Pick<Profile, 'display_name' | 'default_currency' | 'locale'>>;

const AVATAR_BUCKET = 'avatars';
const COLUMNS =
  'id, display_name, avatar_url, locale, default_currency, terms_accepted_at, privacy_accepted_at, consent_version, marketing_opt_in, adult_confirmed_at, must_confirm_age';

interface ProfileValue {
  profile: Profile | null;
  loading: boolean;
  error: string | null;
  /** URL firmada (1 h) de la foto, para mostrarla. */
  avatarUri: string | null;
  reload: () => Promise<void>;
  update: (changes: ProfileChanges) => Promise<void>;
  uploadAvatar: (file: { uri: string; mimeType?: string | null }) => Promise<void>;
  removeAvatar: () => Promise<void>;
  /** `adult`: ha marcado que tiene 18 años o más en esta pantalla. */
  acceptConsents: (marketing: boolean, adult: boolean) => Promise<void>;
  setMarketing: (optIn: boolean) => Promise<void>;
  deleteAccount: () => Promise<void>;
}

interface Loaded {
  profile: Profile | null;
  avatarUri: string | null;
  error: string | null;
}

/** Lee el perfil y firma la URL de la foto. No toca estado de React. */
async function loadProfile(userId: string | null): Promise<Loaded> {
  if (!userId || !supabase) return { profile: null, avatarUri: null, error: null };
  const client = supabase;
  let data: Profile;
  try {
    // Con copia, porque sin el perfil no se abre ninguna pantalla con sesión.
    const r = await loadWithCache('profile', async () => {
      const { data: row, error } = await client.from('profiles').select(COLUMNS).eq('id', userId).single();
      if (error) throw error;
      return row as Profile;
    });
    data = r.data;
    if (r.offlineSince) return { profile: data, avatarUri: null, error: null };
  } catch (e) {
    return { profile: null, avatarUri: null, error: (e as { message?: string }).message ?? String(e) };
  }
  let avatarUri: string | null = null;
  if (data.avatar_url) {
    const signed = await supabase.storage.from(AVATAR_BUCKET).createSignedUrl(data.avatar_url, 3600);
    avatarUri = signed.data?.signedUrl ?? null;
  }
  return { profile: data, avatarUri, error: null };
}

const ProfileContext = createContext<ProfileValue | null>(null);

function db() {
  if (!supabase) throw new Error('not_configured');
  return supabase;
}

export function ProfileProvider({ children }: PropsWithChildren) {
  const { session, signOut } = useAuth();
  const userId = session?.user.id ?? null;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(userId && supabase));
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((r: Loaded) => {
    setLoading(false);
    setError(r.error);
    if (r.profile) setProfile(r.profile);
    setAvatarUri(r.avatarUri);
  }, []);

  const reload = useCallback(async () => apply(await loadProfile(userId)), [apply, userId]);

  useEffect(() => {
    let active = true;
    loadProfile(userId).then((r) => active && apply(r));
    return () => {
      active = false;
    };
  }, [apply, userId]);

  const value: ProfileValue = {
    profile,
    loading,
    error,
    avatarUri,
    reload,
    async update(changes) {
      if (!userId) return;
      const { error: e } = await db().from('profiles').update(changes).eq('id', userId);
      if (e) throw e;
      await reload();
    },
    async uploadAvatar(file) {
      if (!userId) return;
      const photo = await preparePhoto(await (await fetch(file.uri)).arrayBuffer(), file.mimeType ?? 'image/jpeg');
      const contentType = photo.mime;
      const ext = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
      const path = `${userId}/avatar-${Date.now()}.${ext}`;
      const { error: up } = await db()
        .storage.from(AVATAR_BUCKET)
        .upload(path, photo.body, { contentType, upsert: false });
      if (up) throw up;
      const previous = profile?.avatar_url;
      const { error: e } = await db().from('profiles').update({ avatar_url: path }).eq('id', userId);
      if (e) throw e;
      if (previous) await db().storage.from(AVATAR_BUCKET).remove([previous]);
      await reload();
    },
    async removeAvatar() {
      if (!userId || !profile?.avatar_url) return;
      await db().storage.from(AVATAR_BUCKET).remove([profile.avatar_url]);
      const { error: e } = await db().from('profiles').update({ avatar_url: null }).eq('id', userId);
      if (e) throw e;
      await reload();
    },
    async acceptConsents(marketing, adult) {
      // Primero la edad: si se corta a medias, la pantalla sigue ahí y repetir no duplica nada.
      if (adult) {
        const { error: age } = await db().rpc('confirmar_edad', { p_version: CONSENT_VERSION });
        if (age) throw age;
      }
      const { error: e } = await db().rpc('registrar_consentimientos', {
        p_version: CONSENT_VERSION,
        p_marketing: marketing,
      });
      if (e) throw e;
      await reload();
    },
    async setMarketing(optIn) {
      const { error: e } = await db().rpc('cambiar_marketing', { p_opt_in: optIn });
      if (e) throw e;
      await reload();
    },
    async deleteAccount() {
      if (!userId) return;
      // Supabase no deja borrar ficheros por SQL: primero las fotos, luego la cuenta.
      const { data: files } = await db().storage.from(AVATAR_BUCKET).list(userId);
      if (files?.length)
        await db()
          .storage.from(AVATAR_BUCKET)
          .remove(files.map((f) => `${userId}/${f.name}`));
      const guest = (await db().auth.getSession()).data.session?.user.is_anonymous;
      const { error: e } = await db().rpc(guest ? 'borrar_mi_cuenta_invitado' : 'borrar_mi_cuenta');
      if (e) throw e;
      await bankStore.clear(userId).catch(() => undefined);
      await signOut();
    },
  };

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile fuera de ProfileProvider');
  return ctx;
}
