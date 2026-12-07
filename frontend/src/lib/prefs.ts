/** This browser's operator preferences (Settings → Mission defaults / Display). */
export interface Prefs {
  scanEvery: number; // seconds between scanned frames
  theme: "light" | "dark";
}

const KEY = "madukkarai.prefs";
const DEFAULTS: Prefs = { scanEvery: 2, theme: "light" };

export function readPrefs(): Prefs {
  if (typeof localStorage === "undefined") return DEFAULTS;
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<Prefs>) };
  } catch {
    return DEFAULTS;
  }
}

export function savePrefs(p: Partial<Prefs>) {
  const next = { ...readPrefs(), ...p };
  localStorage.setItem(KEY, JSON.stringify(next));
  applyTheme(next.theme);
  return next;
}

export function applyTheme(theme: Prefs["theme"]) {
  const el = document.documentElement;
  el.classList.toggle("dark", theme === "dark");
  el.dataset.theme = theme;
}
