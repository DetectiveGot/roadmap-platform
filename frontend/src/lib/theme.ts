export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

const STORAGE_KEY = "theme";

/**
 * Runs in <head> before the first paint, so a saved theme never flashes.
 * It repeats the check in parseTheme because it must work before any other
 * code has loaded.
 */
export const themeScript = `try{var t=localStorage.getItem("${STORAGE_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

function parseTheme(value: string | null): Theme {
  return THEMES.find((theme) => theme === value) ?? "system";
}

/** System has no attribute: the CSS then follows the device. */
function applyTheme(theme: Theme) {
  if (theme === "system") {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = theme;
  }
}

/** The page itself holds the current theme, so it works when storage is blocked. */
export function getTheme(): Theme {
  return parseTheme(document.documentElement.dataset.theme ?? null);
}

const listeners = new Set<() => void>();

export function setTheme(theme: Theme) {
  applyTheme(theme);
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage can be blocked. The choice still applies until the page closes.
  }
  listeners.forEach((notify) => notify());
}

/** Also follows a change made in another tab. */
export function subscribeToTheme(notify: () => void) {
  function onStorage(event: StorageEvent) {
    // The key is null when all storage is cleared.
    if (event.key === STORAGE_KEY || event.key === null) {
      // Read the saved value: the event may be older than a choice made here.
      applyTheme(parseTheme(localStorage.getItem(STORAGE_KEY)));
      notify();
    }
  }
  listeners.add(notify);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", onStorage);
  };
}
