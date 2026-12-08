/** Light/dark theme. index.html applies the saved choice before the first paint, using the same key. */
export type Theme = 'dark' | 'light';

const KEY = 'theme';

export const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

export function setTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage blocked: the choice lasts until the page is reloaded.
  }
}
