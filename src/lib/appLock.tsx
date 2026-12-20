/**
 * Bloqueo de la app con Face ID, huella o el código del móvil.
 * - Se activa desde Perfil > Seguridad (se guarda en el Keychain/Keystore del dispositivo).
 * - Bloquea al abrir la app y al volver tras LOCK_AFTER_MS en segundo plano.
 * - En web no aplica.
 */
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { t } from '@/i18n/es';

import { shouldLock } from './lockPolicy';

const KEY = 'ec_app_lock_enabled';
const supported = Platform.OS === 'ios' || Platform.OS === 'android';

interface AppLockValue {
  enabled: boolean;
  locked: boolean;
  ready: boolean;
  /** Pide Face ID / huella. Devuelve true si se ha desbloqueado. */
  unlock: () => Promise<boolean>;
  /** Activa (tras comprobar que el móvil lo permite y que eres tú) o desactiva el bloqueo. */
  setEnabled: (value: boolean) => Promise<'ok' | 'unavailable' | 'failed'>;
}

const AppLockContext = createContext<AppLockValue>({
  enabled: false,
  locked: false,
  ready: true,
  unlock: async () => true,
  setEnabled: async () => 'unavailable',
});

async function authenticate() {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: t.lock.prompt,
    cancelLabel: t.deleteAccount.cancel,
    // Si falla la biometría, deja usar el código del móvil (el "PIN" de la fase 1).
    disableDeviceFallback: false,
  });
  return result.success;
}

export function AppLockProvider({ children }: PropsWithChildren) {
  const [enabled, setEnabledState] = useState(false);
  const [locked, setLocked] = useState(false);
  const [ready, setReady] = useState(!supported);
  const backgroundedAt = useRef<number | null>(null);
  const authenticating = useRef(false);

  useEffect(() => {
    if (!supported) return;
    SecureStore.getItemAsync(KEY).then((v) => {
      const on = v === '1';
      setEnabledState(on);
      setLocked(on); // al abrir la app en frío
      setReady(true);
    });
  }, []);

  useEffect(() => {
    if (!supported) return;
    const sub = AppState.addEventListener('change', (state) => {
      // Mientras se muestra Face ID la app pasa a "inactive": no cuenta como salir.
      if (authenticating.current) return;
      if (state === 'background') backgroundedAt.current = Date.now();
      if (state === 'active') {
        if (shouldLock(backgroundedAt.current, Date.now(), enabled)) setLocked(true);
        backgroundedAt.current = null;
      }
    });
    return () => sub.remove();
  }, [enabled]);

  const unlock = useCallback(async () => {
    authenticating.current = true;
    try {
      const ok = await authenticate();
      if (ok) setLocked(false);
      return ok;
    } finally {
      authenticating.current = false;
    }
  }, []);

  const setEnabled = useCallback(async (value: boolean) => {
    if (!supported) return 'unavailable' as const;
    if (value) {
      // Basta con biometría o con un código de desbloqueo configurado en el móvil.
      const level = await LocalAuthentication.getEnrolledLevelAsync();
      if (level === LocalAuthentication.SecurityLevel.NONE) return 'unavailable' as const;
      authenticating.current = true;
      try {
        if (!(await authenticate())) return 'failed' as const;
      } finally {
        authenticating.current = false;
      }
    }
    await SecureStore.setItemAsync(KEY, value ? '1' : '0');
    setEnabledState(value);
    return 'ok' as const;
  }, []);

  return (
    <AppLockContext.Provider value={{ enabled, locked: enabled && locked, ready, unlock, setEnabled }}>
      {children}
    </AppLockContext.Provider>
  );
}

export function useAppLock() {
  return useContext(AppLockContext);
}
