import { generateId } from '../firebase';

export { generateId };

const THEME_MODE_KEY = 'ideacard_theme_mode_v1';

export function readThemePreference(): boolean {
  try {
    const raw = localStorage.getItem(THEME_MODE_KEY);
    if (!raw) return false;
    return JSON.parse(raw) === true;
  } catch {
    return false;
  }
}

export function writeThemePreference(darkMode: boolean): void {
  try {
    localStorage.setItem(THEME_MODE_KEY, JSON.stringify(darkMode));
  } catch {
    // Abaikan jika penyimpanan lokal dibatasi
  }
}
