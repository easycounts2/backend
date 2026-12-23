import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/ui';
import { ThemeProvider } from '@/theme';

const opacity = () => {
  const { style, jestAnimatedStyle } = screen.getByRole('button').props;
  return { ...StyleSheet.flatten(style), ...jestAnimatedStyle?.value }.opacity;
};
const show = (disabled: boolean) => (
  <ThemeProvider>
    <Button label="Guardar" disabled={disabled} />
  </ThemeProvider>
);

/** La opacidad animada gana a la del estilo: si el desactivado no va dentro, se ve como activo. */
describe('botón desactivado', () => {
  it('se ve atenuado, y deja de estarlo al activarse', async () => {
    await render(show(true));
    expect(opacity()).toBe(0.5);
  });
  it('activo se ve entero', async () => {
    await render(show(false));
    expect(opacity()).toBe(1);
  });
});
