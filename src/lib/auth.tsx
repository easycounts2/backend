import type { Session } from '@supabase/supabase-js';
import { createContext, PropsWithChildren, useContext, useEffect, useState } from 'react';

import { bankStore } from '@/features/bank/store';
import { clearOutbox } from '@/features/expenses/outboxStore';

import { supabase } from './supabase';
import { disablePush } from './push';
import { clearOfflineCache } from './offlineCache';
import { openSession } from './openSession';
import { isOffline, storedSession } from './storedSession';

interface AuthValue {
  session: Session | null;
  /** Sesión anónima de invitado (entró por un enlace sin crear cuenta). */
  isGuest: boolean;
  /** true mientras se lee la sesión guardada al abrir la app. */
  loading: boolean;
  /** Sin Supabase configurado se puede entrar en modo local para ver y diseñar la app. */
  localPreview: boolean;
  enterLocalPreview: () => void;
  /** true tras abrir un enlace de "recuperar contraseña": hay que elegir una nueva antes de seguir. */
  passwordRecovery: boolean;
  setPasswordRecovery: (value: boolean) => void;
  /** Sale de este dispositivo. Borra lo que quedara sin enviar: quien llama avisa antes. */
  signOut: () => Promise<void>;
  /** Sale de todos. `false` si no se ha podido (sin conexión): no ha salido de ninguno. */
  signOutEverywhere: () => Promise<boolean>;
}

const AuthContext = createContext<AuthValue>({
  session: null,
  isGuest: false,
  loading: true,
  localPreview: false,
  enterLocalPreview: () => {},
  passwordRecovery: false,
  setPasswordRecovery: () => {},
  signOut: async () => {},
  signOutEverywhere: async () => false,
});

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [localPreview, setLocalPreview] = useState(false);
  const [passwordRecovery, setPasswordRecovery] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    // Si no se puede leer la sesión guardada, se empieza sin ella: mejor volver a entrar que no abrir.
    void openSession({
      fresh: async () => (await client.auth.getSession()).data.session,
      stored: storedSession,
      offline: isOffline(),
    })
      // Si mientras tanto se ha entrado por un enlace, manda esa.
      .then((s) => setSession((now) => now ?? s))
      .finally(() => setLoading(false));
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      // Al abrir, «sin sesión» también puede ser «sin red para renovarla»: eso lo distingue openSession.
      if (next || event !== 'INITIAL_SESSION') setSession(next);
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      if (event === 'SIGNED_OUT') {
        setPasswordRecovery(false);
        // También al borrar la cuenta o si la sesión caduca: no quedan copias en el dispositivo.
        void clearOfflineCache();
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function leave(scope: 'local' | 'global'): Promise<boolean> {
    const userId = session?.user.id;
    // Antes de salir (hace falta la sesión): este móvil deja de recibir avisos de esta cuenta.
    await disablePush();
    // De este dispositivo se sale siempre, aunque no haya red. De todos, solo si el servidor lo confirma.
    const { error } = (await supabase?.auth.signOut({ scope })) ?? {};
    if (error && scope === 'global') return false;
    if (userId) {
      await clearOutbox(userId);
      await bankStore.signedOut(userId).catch(() => undefined);
    }
    setLocalPreview(false);
    setPasswordRecovery(false);
    return true;
  }

  const value: AuthValue = {
    session,
    isGuest: Boolean(session?.user.is_anonymous),
    loading,
    localPreview,
    enterLocalPreview: () => {
      if (!supabase) setLocalPreview(true);
    },
    passwordRecovery,
    setPasswordRecovery,
    signOut: async () => void (await leave('local')),
    signOutEverywhere: () => leave('global'),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
