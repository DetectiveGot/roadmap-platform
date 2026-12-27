import { afterEach, expect, test, vi } from "vitest";
import {
  keepUnsavedNote,
  readUnsavedNote,
  removeAllUnsavedNotes,
  removeUnsavedNote,
} from "./unsaved-note";

afterEach(() => sessionStorage.clear());

test("belongs to one person and one topic", () => {
  keepUnsavedNote("ann", "limits", "text");
  expect(readUnsavedNote("ann", "limits")).toBe("text");
  expect(readUnsavedNote("bob", "limits")).toBeNull();
  expect(readUnsavedNote("ann", "vectors")).toBeNull();
  removeUnsavedNote("ann", "limits");
  expect(readUnsavedNote("ann", "limits")).toBeNull();
});

test("logging out removes every unsaved note and nothing else", () => {
  keepUnsavedNote("ann", "limits", "one");
  keepUnsavedNote("ann", "vectors", "two");
  sessionStorage.setItem("other", "stays");
  removeAllUnsavedNotes();
  expect(Object.keys(sessionStorage)).toEqual(["other"]);
});

test("a full storage does not leave an older copy behind", () => {
  keepUnsavedNote("ann", "limits", "old");
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Full", "QuotaExceededError");
  });
  keepUnsavedNote("ann", "limits", "new");
  expect(readUnsavedNote("ann", "limits")).toBeNull();
});
