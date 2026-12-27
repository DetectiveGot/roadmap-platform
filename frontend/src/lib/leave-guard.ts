/*
 * Asks before the user leaves text that is not saved. Next.js has no way to
 * block leaving a page, so this catches links and the Back button itself.
 */
type Guard = {
  hasUnsaved: () => boolean;
  /** Saves or asks. Resolves to whether leaving is fine. */
  ask: () => Promise<boolean>;
};

/** The parts used here. TypeScript does not describe this browser feature yet. */
interface NavigateEvent extends Event {
  navigationType: "push" | "replace" | "reload" | "traverse";
  destination: { key: string };
}
declare global {
  interface Window {
    navigation?: {
      traverseTo(key: string): void;
      addEventListener(type: "navigate", listener: (event: NavigateEvent) => void): void;
      removeEventListener(type: "navigate", listener: (event: NavigateEvent) => void): void;
    };
  }
}

let current: Guard | null = null;

/** For leaving without a link, such as logging out. */
export async function mayLeave() {
  return !current?.hasUnsaved() || (await current.ask());
}

/** Returns a function that stops guarding. */
export function guardLeaving(guard: Guard) {
  current = guard;
  let destination: (() => void) | null = null;

  async function askFirst(go: () => void) {
    const isAsking = destination !== null;
    // Someone who chooses twice wants the last one.
    destination = go;
    if (isAsking) return;
    const leave = await guard.ask();
    const chosen = destination;
    destination = null;
    if (leave) chosen();
  }

  function onClick(event: MouseEvent) {
    const link =
      event.target instanceof Element ? event.target.closest("a") : null;
    const opensElsewhere =
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey;
    if (
      !link?.href ||
      link.target ||
      opensElsewhere ||
      // The browser asks by itself before another site, with `beforeunload`.
      link.origin !== window.location.origin ||
      link.pathname === window.location.pathname ||
      !guard.hasUnsaved()
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void askFirst(() => link.click());
  }

  // Closing or reloading the tab. The browser shows its own question.
  function onBeforeUnload(event: BeforeUnloadEvent) {
    if (guard.hasUnsaved()) event.preventDefault();
  }

  // Back and Forward. Browsers without this leave at once.
  function onNavigate(event: NavigateEvent) {
    if (
      event.navigationType !== "traverse" ||
      !event.cancelable ||
      !guard.hasUnsaved()
    ) {
      return;
    }
    event.preventDefault();
    const { key } = event.destination;
    void askFirst(() => window.navigation?.traverseTo(key));
  }

  // On the window and before the page's own handlers, so Next.js waits too.
  window.addEventListener("click", onClick, { capture: true });
  window.addEventListener("beforeunload", onBeforeUnload);
  window.navigation?.addEventListener("navigate", onNavigate);
  return () => {
    if (current === guard) current = null;
    window.removeEventListener("click", onClick, { capture: true });
    window.removeEventListener("beforeunload", onBeforeUnload);
    window.navigation?.removeEventListener("navigate", onNavigate);
  };
}
