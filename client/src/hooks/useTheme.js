import { useContext } from 'react';
import { ThemeContext } from '../context/themeContextObject';

const FALLBACK_THEME = {
  theme: 'light',
  isDark: false,
  toggleTheme: () => {},
  setTheme: () => {},
};

export function useTheme() {
  const ctx = useContext(ThemeContext);
  return ctx || FALLBACK_THEME;
}
