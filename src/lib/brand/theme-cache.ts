import { THEMES, type ThemeId } from "./themes";

const PREFIX = "meowscle.box-theme.";

/** Tema guardado para un box (tenant id o código de invitación). */
export function readCachedTheme(key: string): ThemeId | null {
  if (typeof localStorage === "undefined" || !key) return null;
  try {
    const v = localStorage.getItem(PREFIX + key);
    return THEMES.some((t) => t.id === v) ? (v as ThemeId) : null;
  } catch {
    return null;
  }
}

export function writeCachedTheme(key: string, theme: ThemeId) {
  if (typeof localStorage === "undefined" || !key) return;
  try {
    localStorage.setItem(PREFIX + key, theme);
  } catch {
    /* private mode / quota */
  }
}
