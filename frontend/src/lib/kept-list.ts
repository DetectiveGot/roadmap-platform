/*
 * The text of a list, from the first try to create it until that works. If the
 * connection drops, the user can look at their roadmaps and find the text again
 * afterwards. Only in memory, so reloading the page forgets it.
 */
let kept: { userId: string; text: string } | null = null;

/** Never returns text from another person who used this tab. */
export function readKeptList(userId: string) {
  return kept?.userId === userId ? kept.text : null;
}

export function keepList(userId: string, text: string) {
  kept = { userId, text };
}

export function forgetList() {
  kept = null;
}
