import type { Session } from '@supabase/supabase-js';
import { createContext, PropsWithChildren, useContext, useEffect, useState } from 'react';

import { supabase } from './supabase';

interface AuthValue {
  session: Session | null;
  /** true mientras se lee la sesión guardada al abrir la app. */
  loading: boolean;
  /** Sin Supabase configurado se puede entrar en modo local para ver y diseñar la app. */
  localPreview: boolean;
  enterLocalPreview: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue>({
  session: null,
  loading: true,
  localPreview: false,
  enterLocalPreview: () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [localPreview, setLocalPreview] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const value: AuthValue = {
    session,
    loading,
    localPreview,
    enterLocalPreview: () => {
      if (!supabase) setLocalPreview(true);
    },
    signOut: async () => {
      setLocalPreview(false);
      await supabase?.auth.signOut();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
