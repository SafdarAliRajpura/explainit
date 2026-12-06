/**
 * Dark (default, the brand look) or Light. The choice is stored per browser and applied as
 * <html data-theme="…"> before the first render, so the page never flashes the wrong theme.
 */
export const THEMES = ['dark', 'light'];
const STORAGE_KEY = 'explainit_theme';
const META_COLORS = { dark: '#0B0C0E', light: '#F7F3EA' };

export function readTheme() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return THEMES.includes(stored) ? stored : 'dark';
  } catch {
    return 'dark';
  }
}

export function applyTheme(theme) {
  const value = THEMES.includes(theme) ? theme : 'dark';
  document.documentElement.dataset.theme = value;
  document.documentElement.style.colorScheme = value;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META_COLORS[value]);
  return value;
}

export function saveTheme(theme) {
  const value = applyTheme(theme);
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    /* storage unavailable: the theme still applies for this visit */
  }
  return value;
}
