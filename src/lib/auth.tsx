import type { Session } from '@supabase/supabase-js';
import { createContext, PropsWithChildren, useContext, useEffect, useState } from 'react';

import { supabase } from './supabase';
import { disablePush } from './push';
import { clearOfflineCache } from './offlineCache';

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
  signOut: () => Promise<void>;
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
});

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [localPreview, setLocalPreview] = useState(false);
  const [passwordRecovery, setPasswordRecovery] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      // Si no se puede leer la sesión guardada, se empieza sin ella: mejor volver a entrar que no abrir.
      .catch(() => undefined)
      .finally(() => setLoading(false));
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      if (event === 'SIGNED_OUT') {
        setPasswordRecovery(false);
        // También al borrar la cuenta o si la sesión caduca: no quedan copias en el dispositivo.
        void clearOfflineCache();
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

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
    signOut: async () => {
      setLocalPreview(false);
      setPasswordRecovery(false);
      // Antes de salir (hace falta la sesión): este móvil deja de recibir avisos de esta cuenta.
      await disablePush();
      await supabase?.auth.signOut();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
