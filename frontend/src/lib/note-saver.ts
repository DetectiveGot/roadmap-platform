/** Saving starts this long after typing stops. */
export const SAVE_DELAY_MS = 1_000;

export type SaveState =
  | { status: "saved" }
  /** Typing has not stopped for long enough yet. */
  | { status: "waiting" }
  | { status: "saving" }
  /** Stays until a save works, also while typing goes on. */
  | { status: "failed"; error: unknown };

/**
 * Saves a note while someone writes. Only one save runs at a time, so an older
 * text can never arrive after a newer one.
 */
export function createNoteSaver({
  savedText,
  send,
  onState,
}: {
  /** What the backend has now. Empty if there is no note yet. */
  savedText: string;
  send: (text: string) => Promise<unknown>;
  onState: (state: SaveState) => void;
}) {
  let latest = savedText;
  /** Null after a failure: the backend may have the old text or the new one. */
  let saved: string | null = savedText;
  let state: SaveState = { status: "saved" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | undefined;
  let stopped = false;

  function show(next: SaveState) {
    if (stopped) return;
    state = next;
    onState(next);
  }

  function stopWaiting() {
    clearTimeout(timer);
    timer = undefined;
  }

  async function sendLatest() {
    do {
      const text = latest;
      show({ status: "saving" });
      try {
        await send(text);
      } catch (error) {
        saved = null;
        show({ status: "failed", error });
        return;
      }
      saved = text;
      // Text typed meanwhile goes next, unless its own wait is still running.
    } while (latest !== saved && !timer && !stopped);
    show({ status: latest === saved ? "saved" : "waiting" });
  }

  function hasUnsaved() {
    return !stopped && latest !== saved;
  }

  /** Gives up on text that is not saved. A save that is running goes on. */
  function stop() {
    stopWaiting();
    stopped = true;
  }

  /**
   * Saves without waiting, for leaving the topic and for "Try again". Resolves
   * to whether the latest text is saved.
   */
  async function saveNow() {
    stopWaiting();
    if (!running && hasUnsaved()) {
      running = sendLatest().finally(() => {
        running = undefined;
      });
    }
    await running;
    return latest === saved;
  }

  /** Call this each time the text changes. */
  function change(text: string) {
    latest = text;
    stopWaiting();
    if (!running && latest === saved) {
      show({ status: "saved" });
      return;
    }
    timer = setTimeout(() => void saveNow(), SAVE_DELAY_MS);
    if (!running && state.status !== "failed") show({ status: "waiting" });
  }

  return { change, saveNow, hasUnsaved, stop };
}
