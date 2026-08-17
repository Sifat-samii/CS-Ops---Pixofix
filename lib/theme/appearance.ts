export const THEME_STORAGE_KEY = "tuuo-theme";

export type Appearance = "dark" | "light";

export function isAppearance(value: string | null | undefined): value is Appearance {
  return value === "dark" || value === "light";
}

export function readStoredAppearance(): Appearance {
  if (typeof window === "undefined") {
    return "dark";
  }
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isAppearance(stored) ? stored : "dark";
  } catch {
    return "dark";
  }
}

export function applyAppearance(theme: Appearance): void {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore quota / private-mode failures; the in-session class still applies.
  }
}

export function toggleAppearance(current: Appearance): Appearance {
  return current === "dark" ? "light" : "dark";
}

export const THEME_BOOTSTRAP_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;}catch(e){}`;
