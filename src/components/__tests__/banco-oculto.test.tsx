import { render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import TabsLayout from '@/app/(app)/(tabs)/_layout';
import { BANK_READY } from '@/features/bank/available';
import { BankWaitlist } from '@/features/bank/BankWaitlist';
import { INCLUDED_NOW } from '@/features/billing/plans';
import { STEPS } from '@/features/onboarding/plan';
import { t } from '@/i18n';
import { ThemeProvider } from '@/theme';

const mockTabs: Record<string, { href?: string | null }> = {};
let mockJoined = false;

jest.mock('expo-router', () => {
  function Tabs({ children }: { children: ReactNode }) {
    return children;
  }
  Tabs.Screen = function Screen({ name, options }: { name: string; options: { href?: string | null } }) {
    mockTabs[name] = options;
    return null;
  };
  return { Tabs, useFocusEffect: (f: () => void) => jest.requireActual('react').useEffect(f, [f]) };
});
jest.mock('expo-router/tabs', () => ({ BottomTabBar: () => null }));
jest.mock('@/features/ledger/attention', () => ({ useAttention: () => false }));
jest.mock('@/lib/guest', () => ({ isGuestSession: async () => false }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({ maybeSingle: async () => ({ data: mockJoined ? { user_id: 'u1' } : null }) }),
    }),
  },
}));

const show = (what: ReactNode) => render(<ThemeProvider>{what}</ThemeProvider>);
const w = t.movements.waitlist;

describe('sin proveedor de banco, la app no lo ofrece', () => {
  it('el interruptor está apagado', () => expect(BANK_READY).toBe(false));

  it('«Movimientos» no sale entre las pestañas; las otras tres, sí', async () => {
    await show(<TabsLayout />);
    expect(mockTabs.movimientos.href).toBeNull();
    for (const name of ['index', 'actividad', 'perfil']) expect(mockTabs[name].href).toBeUndefined();
  });

  it('al empezar no se pregunta por el banco, ni el pase lo anuncia', () => {
    expect(STEPS).toEqual(['who', 'split']);
    expect(INCLUDED_NOW).not.toContain('bank');
  });

  it('quien ya estaba en la lista de espera puede salir desde Perfil', async () => {
    mockJoined = true;
    await show(<BankWaitlist onlyJoined />);
    await waitFor(() => expect(screen.getByText(w.leave)).toBeTruthy());
  });

  it('y a quien no estaba no se le ofrece', async () => {
    mockJoined = false;
    await show(<BankWaitlist onlyJoined />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(w.join)).toBeNull();
  });
});
