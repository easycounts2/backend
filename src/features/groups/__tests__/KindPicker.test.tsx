import { fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/i18n';
import { ThemeProvider } from '@/theme';

import { KindPicker } from '../KindPicker';
import type { GroupKind } from '../types';

const show = (value: GroupKind, onChange = jest.fn()) =>
  render(
    <ThemeProvider>
      <KindPicker value={value} onChange={onChange} />
    </ThemeProvider>,
  );
const shown = () => screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel);
const names = (kinds: GroupKind[]) => kinds.map((k) => t.groups.kinds[k]);
const FIRST: GroupKind[] = ['familia', 'pareja', 'coparentalidad', 'piso', 'viaje'];

it('enseña los cinco de entrada y el resto tras «Más opciones»', async () => {
  const onChange = jest.fn();
  await show('piso', onChange);
  expect(shown()).toEqual(names(FIRST));
  await fireEvent.press(screen.getByRole('button', { name: t.firstGroup.more }));
  expect(shown()).toEqual(names([...FIRST, 'amigos', 'evento', 'otro']));
  await fireEvent.press(screen.getByRole('radio', { name: t.groups.kinds.evento }));
  expect(onChange).toHaveBeenCalledWith('evento');
});

it('un grupo que ya es de los de dentro se ve elegido, sin abrir nada', async () => {
  await show('amigos');
  expect(shown()).toEqual(names([...FIRST, 'amigos', 'evento', 'otro']));
});
