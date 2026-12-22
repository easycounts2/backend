import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import SignUp from '@/app/(auth)/registro';
import { t } from '@/i18n';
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

  it('no pide permisos opcionales ni enseña datos de ejemplo; las condiciones van en una línea con enlaces', async () => {
    await renderScreen();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.queryByPlaceholderText(/.+/)).toBeNull();
    expect(screen.getByText(t.consent.termsLink)).toBeTruthy();
    expect(screen.getByText(t.consent.privacyLink)).toBeTruthy();
  });

  it('cada campo avisa al salir de él, no mientras se escribe, y no envía nada si falta algo', async () => {
    await renderScreen();
    const email = screen.getByLabelText(t.auth.email);
    await fireEvent.changeText(email, 'lucia@');
    expect(screen.queryByText(t.auth.validation.emailInvalid)).toBeNull();
    await fireEvent(email, 'blur');
    expect(screen.getByText(t.auth.validation.emailInvalid)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: t.auth.signUp.submit }));
    expect(screen.getByText(t.auth.validation.nameRequired)).toBeTruthy();
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it('crea la cuenta y lleva a "revisa tu email"', async () => {
    mockSignUp.mockResolvedValue({ needsConfirmation: true });
    await renderScreen();
    await fireEvent.changeText(screen.getByLabelText(t.auth.name), 'Lucía');
    await fireEvent.changeText(screen.getByLabelText(t.auth.email), 'lucia@example.com');
    await fireEvent.changeText(screen.getByLabelText(t.auth.password), 'cuentasclaras26');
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
    await fireEvent.press(screen.getByRole('button', { name: t.auth.signUp.submit }));
    expect(await screen.findByText(t.auth.errors.userExists)).toBeTruthy();
  });
});
