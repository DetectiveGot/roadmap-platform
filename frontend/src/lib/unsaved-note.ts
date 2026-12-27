/*
 * A copy of note text that is not saved yet, in case the session ends or the
 * page reloads. The browser removes it when the tab closes. The user's ID is
 * part of the name, so another person who signs in here is never offered it.
 */
const PREFIX = "unsaved-note:";

const nameOf = (userId: string, topicId: string) =>
  `${PREFIX}${userId}:${topicId}`;

export function readUnsavedNote(userId: string, topicId: string) {
  try {
    return sessionStorage.getItem(nameOf(userId, topicId));
  } catch {
    return null;
  }
}

export function keepUnsavedNote(userId: string, topicId: string, text: string) {
  try {
    sessionStorage.setItem(nameOf(userId, topicId), text);
  } catch {
    // Storage is full or blocked. An older copy would be misleading.
    removeUnsavedNote(userId, topicId);
  }
}

export function removeUnsavedNote(userId: string, topicId: string) {
  try {
    sessionStorage.removeItem(nameOf(userId, topicId));
  } catch {
    // Storage is blocked, so there is nothing to remove.
  }
}

/** For logging out. */
export function removeAllUnsavedNotes() {
  try {
    for (const name of Object.keys(sessionStorage)) {
      if (name.startsWith(PREFIX)) sessionStorage.removeItem(name);
    }
  } catch {
    // Storage is blocked, so there is nothing to remove.
  }
}
