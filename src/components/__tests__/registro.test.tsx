import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import SignUp from '@/app/(auth)/registro';
import { t } from '@/i18n/es';
import { ThemeProvider } from '@/theme';

const mockReplace = jest.fn();
const mockSignUp = jest.fn();

jest.mock('expo-router', () => ({ router: { replace: (...a: unknown[]) => mockReplace(...a), push: jest.fn() } }));
jest.mock('@/lib/authActions', () => ({
  signUpWithEmail: (...a: unknown[]) => mockSignUp(...a),
  signInWithApple: jest.fn(),
  signInWithGoogle: jest.fn(),
}));
jest.mock('expo-apple-authentication', () => ({ isAvailableAsync: jest.fn().mockResolvedValue(false) }));

function renderScreen() {
  return render(
    <ThemeProvider>
      <SignUp />
    </ThemeProvider>,
  );
}

describe('registro', () => {
  beforeEach(() => {
    mockReplace.mockReset();
    mockSignUp.mockReset();
  });

  it('no envía nada sin aceptar las condiciones y explica por qué', async () => {
    await renderScreen();
    await fireEvent.changeText(screen.getByLabelText(t.auth.name), 'Lucía');
    await fireEvent.changeText(screen.getByLabelText(t.auth.email), 'lucia@example.com');
    await fireEvent.changeText(screen.getByLabelText(t.auth.password), 'cuentasclaras26');
    await fireEvent.press(screen.getByRole('button', { name: t.auth.signUp.submit }));
    expect(await screen.findByText(t.auth.validation.termsRequired)).toBeTruthy();
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it('crea la cuenta y lleva a "revisa tu email"', async () => {
    mockSignUp.mockResolvedValue({ needsConfirmation: true });
    await renderScreen();
    await fireEvent.changeText(screen.getByLabelText(t.auth.name), 'Lucía');
    await fireEvent.changeText(screen.getByLabelText(t.auth.email), 'lucia@example.com');
    await fireEvent.changeText(screen.getByLabelText(t.auth.password), 'cuentasclaras26');
    await fireEvent.press(screen.getAllByRole('checkbox')[0]);
    await fireEvent.press(screen.getByRole('button', { name: t.auth.signUp.submit }));
    await waitFor(() =>
      expect(mockSignUp).toHaveBeenCalledWith({
        name: 'Lucía',
        email: 'lucia@example.com',
        password: 'cuentasclaras26',
        marketing: false,
      }),
    );
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/revisa-email',
      params: { email: 'lucia@example.com', motivo: 'registro' },
    });
  });

  it('muestra el error de Supabase en castellano', async () => {
    mockSignUp.mockRejectedValue({ code: 'user_already_exists' });
    await renderScreen();
    await fireEvent.changeText(screen.getByLabelText(t.auth.name), 'Lucía');
    await fireEvent.changeText(screen.getByLabelText(t.auth.email), 'lucia@example.com');
    await fireEvent.changeText(screen.getByLabelText(t.auth.password), 'cuentasclaras26');
    await fireEvent.press(screen.getAllByRole('checkbox')[0]);
    await fireEvent.press(screen.getByRole('button', { name: t.auth.signUp.submit }));
    expect(await screen.findByText(t.auth.errors.userExists)).toBeTruthy();
  });
});
