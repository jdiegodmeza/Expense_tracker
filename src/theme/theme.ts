// Tema de la app: automático (sigue al celular), claro u oscuro.
// Se guarda en localStorage para aplicarlo antes de que cargue la base de datos (sin parpadeo).
export type ThemeChoice = 'auto' | 'claro' | 'oscuro';
const KEY = 'mf-theme';

export function getTheme(): ThemeChoice {
  const v = localStorage.getItem(KEY);
  return v === 'claro' || v === 'oscuro' ? v : 'auto';
}

export function applyTheme(choice: ThemeChoice = getTheme()) {
  const root = document.documentElement;
  if (choice === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', choice === 'oscuro' ? 'dark' : 'light');
  const dark = choice === 'oscuro' || (choice === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#16181d' : '#1d4ed8');
}

export function setTheme(choice: ThemeChoice) {
  if (choice === 'auto') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, choice);
  applyTheme(choice);
}

// Si el tema es automático, actualiza el color de la barra del sistema cuando cambia el del celular.
export function watchSystemTheme() {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());
}
