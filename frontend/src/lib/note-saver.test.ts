import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createNoteSaver, SAVE_DELAY_MS } from "./note-saver";

/** Every text sent to the backend, with a way to answer it. */
let sends: { text: string; succeed: () => void; fail: (error: Error) => void }[];
let shown: string[];

beforeEach(() => {
  vi.useFakeTimers();
  sends = [];
  shown = [];
});

afterEach(() => {
  vi.useRealTimers();
});

function open(savedText = "") {
  return createNoteSaver({
    savedText,
    send: (text) =>
      new Promise<void>((succeed, fail) => sends.push({ text, succeed, fail })),
    onState: ({ status }) => shown.push(status),
  });
}

const pause = (ms = SAVE_DELAY_MS) => vi.advanceTimersByTimeAsync(ms);
const sentTexts = () => sends.map(({ text }) => text);

test("stopping gives up on the text, also during a save", async () => {
  const note = open();
  note.change("a");
  expect(note.hasUnsaved()).toBe(true);
  await pause();
  note.change("ab");
  note.stop();
  expect(note.hasUnsaved()).toBe(false);
  sends[0].succeed();
  await note.saveNow();
  await pause();
  expect(sentTexts()).toEqual(["a"]);
});

test("saves once, after typing stops", async () => {
  const note = open();
  note.change("a");
  await pause(SAVE_DELAY_MS - 1);
  note.change("ab");
  await pause(SAVE_DELAY_MS - 1);
  expect(sends).toHaveLength(0);
  await pause(1);
  expect(sentTexts()).toEqual(["ab"]);
  sends[0].succeed();
  await pause();
  expect(sends).toHaveLength(1);
  expect(shown.at(-1)).toBe("saved");
});

test("text typed during a save goes next, never at the same time", async () => {
  const note = open();
  note.change("a");
  await pause();
  note.change("ab");
  note.change("abc");
  await pause();
  expect(sentTexts()).toEqual(["a"]);
  sends[0].succeed();
  await pause(0);
  expect(sentTexts()).toEqual(["a", "abc"]);
  sends[1].succeed();
  await pause(0);
  expect(shown.at(-1)).toBe("saved");
});

test("still waits for typing to stop when a save ends first", async () => {
  const note = open();
  note.change("a");
  await pause();
  note.change("ab");
  sends[0].succeed();
  await pause(0);
  expect(shown.at(-1)).toBe("waiting");
  expect(sends).toHaveLength(1);
  await pause();
  expect(sentTexts()).toEqual(["a", "ab"]);
});

test("does not save text that is back to what was saved", async () => {
  const note = open("a");
  note.change("ab");
  note.change("a");
  await pause();
  expect(sends).toHaveLength(0);
  expect(shown.at(-1)).toBe("saved");
});

test("a failed save waits for the user, then sends the latest text", async () => {
  const note = open();
  note.change("a");
  await pause();
  sends[0].fail(new Error("offline"));
  await pause(60_000);
  expect(sends).toHaveLength(1);
  expect(shown.at(-1)).toBe("failed");

  const saved = note.saveNow();
  sends[1].succeed();
  expect(await saved).toBe(true);
  expect(sentTexts()).toEqual(["a", "a"]);
});

test("typing after a failure keeps the problem visible and saves again", async () => {
  const note = open();
  note.change("too long");
  await pause();
  sends[0].fail(new Error("too long"));
  await pause(0);
  note.change("short");
  expect(shown.at(-1)).toBe("failed");
  await pause();
  expect(sentTexts()).toEqual(["too long", "short"]);
});

test("after a failure, going back to the old text is saved too", async () => {
  // The failed text may have reached the backend.
  const note = open("old");
  note.change("new");
  await pause();
  sends[0].fail(new Error("offline"));
  await pause(0);
  note.change("old");
  await pause();
  expect(sentTexts()).toEqual(["new", "old"]);
});

test("leaving saves at once and waits for the newest text", async () => {
  const note = open();
  note.change("a");
  await pause();
  note.change("ab");
  const saved = note.saveNow();
  sends[0].succeed();
  await pause(0);
  expect(sentTexts()).toEqual(["a", "ab"]);
  sends[1].succeed();
  expect(await saved).toBe(true);
});

test("leaving finds out that the text could not be saved", async () => {
  const note = open();
  note.change("a");
  const saved = note.saveNow();
  sends[0].fail(new Error("offline"));
  expect(await saved).toBe(false);
});

test("leaving without changes sends nothing", async () => {
  expect(await open("a").saveNow()).toBe(true);
  expect(sends).toHaveLength(0);
});
