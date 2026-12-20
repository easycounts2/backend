import { createContext, PropsWithChildren, useContext } from 'react';
import { useColorScheme } from 'react-native';

import { Palette, palettes } from './tokens';

interface ThemeValue {
  scheme: 'light' | 'dark';
  colors: Palette;
}

const ThemeContext = createContext<ThemeValue>({ scheme: 'light', colors: palettes.light });

export function ThemeProvider({ children }: PropsWithChildren) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return <ThemeContext.Provider value={{ scheme, colors: palettes[scheme] }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
