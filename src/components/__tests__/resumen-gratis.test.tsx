import { render, screen } from '@testing-library/react-native';

import GroupStatsScreen from '@/app/(app)/grupos/[id]/estadisticas';
import { t } from '@/i18n';
import { ThemeProvider } from '@/theme';

let mockPremium = false;
const mockGasto = {
  id: 'e1',
  status: 'accepted',
  category: 'supermercado',
  amount_cents: 4000,
  spent_at: '2026-12-10',
  payers: [{ member_id: 'ana', amount_cents: 4000 }],
  shares: [{ member_id: 'ana', amount_cents: 4000 }],
};

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ id: 'g1', mes: '2026-12-01' }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: null }));
jest.mock('@/features/billing/hooks', () => ({ useGroupBilling: () => ({ premium: mockPremium }) }));
jest.mock('@/features/groups/hooks', () => ({
  useGroup: () => ({
    data: { id: 'g1', kind: 'piso', currency: 'EUR', members: [{ id: 'ana', display_name: 'Ana' }] },
    loading: false,
    error: null,
    reload: jest.fn(),
  }),
}));
jest.mock('@/features/expenses/hooks', () => ({
  useLedger: () => ({ data: { expenses: [mockGasto], balances: [] }, error: null }),
}));
jest.mock('@/features/stats/ShareCard', () => ({ ShareCard: () => null }));
jest.mock('@/features/stats/shareImage', () => ({ shareCardImage: jest.fn() }));

const s = t.stats;
const show = () =>
  render(
    <ThemeProvider>
      <GroupStatsScreen />
    </ThemeProvider>,
  );

beforeAll(() => jest.useFakeTimers({ now: new Date('2026-12-28T12:00:00Z') }));
afterAll(() => jest.useRealTimers());

describe('el resumen para compartir es gratis', () => {
  it('sin pase se comparte el mes y el año; el desglose queda detrás del pase', async () => {
    mockPremium = false;
    await show();
    expect(screen.getByText(s.card.shareImage)).toBeTruthy();
    expect(screen.getByText(s.card.shareText)).toBeTruthy();
    expect(screen.getByText(s.year.open)).toBeTruthy();
    expect(screen.getByText(t.premium.seePass)).toBeTruthy();
    expect(screen.queryByText(s.byCategory)).toBeNull();
    expect(screen.queryByText(s.trend)).toBeNull();
  });

  it('con pase está todo y no se vende nada', async () => {
    mockPremium = true;
    await show();
    expect(screen.getByText(s.card.shareImage)).toBeTruthy();
    expect(screen.getByText(s.byCategory)).toBeTruthy();
    expect(screen.queryByText(t.premium.seePass)).toBeNull();
  });
});
