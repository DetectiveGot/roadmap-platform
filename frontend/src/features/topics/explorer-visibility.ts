import { useSyncExternalStore } from "react";

const STORAGE_KEY = "explorer-hidden";

// Kept here as well, so the button still works when storage is blocked.
let hidden: boolean | null = null;
const listeners = new Set<() => void>();

function isHidden() {
  if (hidden === null) {
    try {
      hidden = localStorage.getItem(STORAGE_KEY) === "true";
    } catch {
      hidden = false;
    }
  }
  return hidden;
}

export function setExplorerHidden(next: boolean) {
  hidden = next;
  try {
    localStorage.setItem(STORAGE_KEY, String(next));
  } catch {
    // The choice still applies until the page closes.
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

/** Whether the user hid the desktop explorer. Remembered on this device. */
export function useExplorerHidden() {
  return useSyncExternalStore(subscribe, isHidden, () => false);
}
