import {
  createContext,
  type PropsWithChildren,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { HostInstance } from 'react-native';

import { pendingInvite } from '@/features/groups/invites';
import { useAuth } from '@/lib/auth';
import { needsConsent } from '@/lib/legal';
import { useProfile } from '@/lib/profile';
import { livingCircle } from '@/theme';

import { shouldPlay } from './policy';
import { entranceStore } from './store';
import type { Pose } from './timeline';

/** Dónde aterriza el círculo: el de «Crear mi primer grupo», medido en pantalla. */
export type Landing = Pick<Pose, 'cx' | 'cy' | 'gap'> & { d: number };
type Measure = () => Promise<Landing | null>;
export type EntranceState = 'checking' | 'idle' | 'first' | 'replay';

interface Value {
  state: EntranceState;
  replay: () => void;
  finish: () => void;
  /** La pantalla de llegada se mide a sí misma cuando se le pide. */
  landing: RefObject<Measure | null>;
  setLanding: (measure: Measure | null) => void;
}

const Context = createContext<Value>({
  state: 'idle',
  replay: () => undefined,
  finish: () => undefined,
  landing: { current: null },
  setLanding: () => undefined,
});
export const useEntrance = () => useContext(Context);

export function EntranceProvider({ children }: PropsWithChildren) {
  const { session, passwordRecovery } = useAuth();
  const { profile, loading } = useProfile();
  // Primero, los textos legales pendientes (Apple, Google) o la contraseña nueva.
  const user = session?.user;
  const unknown = loading && !profile && user?.app_metadata.provider !== 'email';
  const blocked = passwordRecovery || unknown || needsConsent(profile);
  // Sin cuenta nueva no hay nada que comprobar: la app se pinta como siempre, sin un fotograma de espera.
  const [state, setState] = useState<EntranceState>(() => (shouldPlay(user, false) ? 'checking' : 'idle'));
  const landing = useRef<Measure | null>(null);
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    if (state !== 'checking' || blocked) return;
    let alive = true;
    void (async () => {
      const u = userRef.current;
      const [seen, invite] = await Promise.all([
        u ? entranceStore.seen(u.id) : true,
        pendingInvite.peek().catch(() => null),
      ]);
      if (!alive) return;
      const play = shouldPlay(u, seen);
      // Quien llega por una invitación viene a entrar en un grupo, no a crear el primero.
      setState(play && !invite ? 'first' : 'idle');
      // También se apunta en ese caso: si no, le saltaría otro día.
      if (play && u) void entranceStore.markSeen(u.id);
    })();
    return () => {
      alive = false;
    };
  }, [state, blocked]);

  const replay = useCallback(() => setState('replay'), []);
  const finish = useCallback(() => setState('idle'), []);
  const setLanding = useCallback((measure: Measure | null) => {
    landing.current = measure;
  }, []);
  const value = useMemo(() => ({ state, replay, finish, landing, setLanding }), [state, replay, finish, setLanding]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** La pantalla de llegada dice dónde está su círculo, en reposo, para que el de la entrada aterrice encima. */
export function useLandingCircle(ref: RefObject<HostInstance | null>, d: number, open: number) {
  const { setLanding } = useEntrance();
  useEffect(() => {
    setLanding(
      () =>
        new Promise((resolve) => {
          if (!ref.current) return resolve(null);
          ref.current.measureInWindow((x, y, w) => {
            const rest = d * (livingCircle.closed + open * livingCircle.open);
            resolve(w ? { cx: x + w / 2, cy: y + (d + rest) / 2, d, gap: rest / d } : null);
          });
        }),
    );
    return () => setLanding(null);
  }, [ref, d, open, setLanding]);
}
