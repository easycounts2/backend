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

const age = () => screen.getByRole('checkbox', { name: t.consent.age });

describe('registro', () => {
  beforeEach(() => {
    mockReplace.mockReset();
    mockSignUp.mockReset();
  });

  it('la única casilla es la de la edad, sin marcar; ni permisos opcionales ni datos de ejemplo', async () => {
    await renderScreen();
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(age().props.accessibilityState).toMatchObject({ checked: false });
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
    await fireEvent.press(age());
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

  it('sin decir que tiene 18 años o más no se crea nada, y dice por qué', async () => {
    await renderScreen();
    await fireEvent.changeText(screen.getByLabelText(t.auth.name), 'Lucía');
    await fireEvent.changeText(screen.getByLabelText(t.auth.email), 'lucia@example.com');
    await fireEvent.changeText(screen.getByLabelText(t.auth.password), 'cuentasclaras26');
    expect(screen.queryByText(t.consent.ageRequired)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t.auth.signUp.submit }));
    expect(screen.getByText(t.consent.ageRequired)).toBeTruthy();
    expect(mockSignUp).not.toHaveBeenCalled();
    await fireEvent.press(age());
    expect(screen.queryByText(t.consent.ageRequired)).toBeNull();
  });

  it('muestra el error de Supabase en castellano', async () => {
    mockSignUp.mockRejectedValue({ code: 'user_already_exists' });
    await renderScreen();
    await fireEvent.changeText(screen.getByLabelText(t.auth.name), 'Lucía');
    await fireEvent.changeText(screen.getByLabelText(t.auth.email), 'lucia@example.com');
    await fireEvent.changeText(screen.getByLabelText(t.auth.password), 'cuentasclaras26');
    await fireEvent.press(age());
    await fireEvent.press(screen.getByRole('button', { name: t.auth.signUp.submit }));
    expect(await screen.findByText(t.auth.errors.userExists)).toBeTruthy();
  });
});
