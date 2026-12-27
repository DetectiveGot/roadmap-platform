import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConfirmationProvider } from "@/components/confirmation";
import { DataProvider } from "@/lib/api/data-provider";
import { FakeAccount } from "@/lib/fake-account";
import { mayLeave } from "@/lib/leave-guard";
import { readUnsavedNote } from "@/lib/unsaved-note";
import { TopicNotes } from "./topic-notes";

/** What the fake backend holds, and every text it was sent. */
let stored: string | null;
let sent: string[];
/** Replaces the backend's next answers to a save. */
let answerSave: (() => Response | Promise<Response>) | null;
/** How many times the note was deleted, and what replaces the next answers. */
let deletions: number;
let answerDelete: (() => Response | Promise<Response>) | null;

const time = "2020-01-05T00:00:00Z";
const refuse = (status: number, code: string) =>
  Response.json({ code, message: "" }, { status });
const noteAnswer = (content: string) =>
  Response.json({ topic_id: "t", content, created_at: time, updated_at: time });

beforeEach(() => {
  stored = null;
  sent = [];
  answerSave = null;
  deletions = 0;
  answerDelete = null;
  sessionStorage.clear();
  opened.mockClear();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    if (request.method === "GET") {
      return stored === null ? refuse(404, "NOT_FOUND") : noteAnswer(stored);
    }
    if (request.method === "DELETE") {
      deletions++;
      if (answerDelete) return answerDelete();
      if (stored === null) return refuse(404, "NOT_FOUND");
      stored = null;
      return new Response(null, { status: 204 });
    }
    const { content } = await request.json();
    sent.push(content);
    if (answerSave) return answerSave();
    stored = content;
    return noteAnswer(content);
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const opened = vi.fn();
const page = (open: boolean) => (
  <FakeAccount>
    <a
      href="/elsewhere"
      onClick={(event) => {
        event.preventDefault();
        opened();
      }}
    >
      Elsewhere
    </a>
    <DataProvider>
      <ConfirmationProvider>
        {open && <TopicNotes topic={{ id: "t", title: "Limits" }} />}
      </ConfirmationProvider>
    </DataProvider>
  </FakeAccount>
);
const field = () => screen.getByRole<HTMLTextAreaElement>("textbox");
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

async function startWriting() {
  const view = render(page(true));
  fireEvent.click(await screen.findByRole("button", { name: "Write a note" }));
  return view;
}

test("starts a first note and saves once typing stops", async () => {
  await startWriting();
  expect(document.activeElement).toBe(field());
  expect(sent).toEqual([]);
  type("a");
  type("ab");
  expect(screen.getByText("Saving…")).toBeDefined();
  expect(sent).toEqual([]);
  await wait(1_500);
  expect(sent).toEqual(["ab"]);
  expect(screen.getByText("Saved")).toBeDefined();
});

test("previews the text being written, and keeps the field for later", async () => {
  stored = "old";
  render(page(true));
  fireEvent.click(await screen.findByRole("button", { name: "Write" }));
  expect(field().value).toBe("old");
  type("# New");
  const before = field();
  press("Preview");
  expect(
    await screen.findByRole("heading", { name: "New" }, { timeout: 5_000 }),
  ).toBeDefined();
  expect(screen.queryByRole("textbox")).toBeNull();
  press("Write");
  expect(field()).toBe(before);
  expect(document.activeElement).toBe(before);
});

test("clearing the text keeps the editor open", async () => {
  await startWriting();
  type("a");
  type("");
  expect(field().value).toBe("");
  press("Preview");
  expect(screen.getByText(/Nothing to preview yet/)).toBeDefined();
});

test("a failed save keeps the text and can be tried again", async () => {
  answerSave = () => refuse(500, "INTERNAL_ERROR");
  await startWriting();
  type("keep me");
  await wait(1_500);
  expect(screen.getByText("Not saved yet")).toBeDefined();
  expect(screen.getByRole("alert").textContent).toContain(
    "Your draft is still here.",
  );
  expect(field().value).toBe("keep me");
  answerSave = null;
  press("Try again");
  await wait(100);
  expect(stored).toBe("keep me");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("Saved")).toBeDefined();
});

test("offers no retry when sending the same text cannot help", async () => {
  answerSave = () => refuse(404, "NOT_FOUND");
  await startWriting();
  type("x");
  await wait(1_500);
  expect(screen.getByRole("alert").textContent).toContain(
    "This topic no longer exists.",
  );
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
});

test("leaving saves at once, and coming back waits for that save", async () => {
  let finish = () => {};
  answerSave = () =>
    new Promise((resolve) => {
      finish = () => {
        stored = "last words";
        resolve(noteAnswer("last words"));
      };
    });
  const view = await startWriting();
  type("last words");
  view.rerender(page(false));
  await wait(50);
  expect(sent).toEqual(["last words"]);
  view.rerender(page(true));
  await wait(50);
  expect(screen.queryByText("No note yet")).toBeNull();
  expect(screen.getByText("Loading…")).toBeDefined();
  finish();
  await wait(50);
  fireEvent.click(await screen.findByRole("button", { name: "Write" }));
  expect(field().value).toBe("last words");
});

const offline = () => Promise.reject(new TypeError("Failed to fetch"));
const goElsewhere = async () => {
  fireEvent.click(screen.getByRole("link", { name: "Elsewhere", hidden: true }));
  await wait(50);
};
const copy = () => readUnsavedNote("me", "t");

test("a link saves first, and does not ask if that works", async () => {
  await startWriting();
  type("quick");
  expect(copy()).toBe("quick");
  await goElsewhere();
  expect(stored).toBe("quick");
  expect(copy()).toBeNull();
  expect(opened).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("a link asks if the text cannot be saved", async () => {
  answerSave = offline;
  await startWriting();
  type("precious");
  await goElsewhere();
  screen.getByRole("dialog", { name: "Leave without saving?" });
  expect(opened).not.toHaveBeenCalled();
  press("Keep editing");
  await wait(50);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(field().value).toBe("precious");
  expect(copy()).toBe("precious");

  await goElsewhere();
  const before = sent.length;
  press("Discard changes");
  await wait(2_000);
  expect(opened).toHaveBeenCalledTimes(1);
  expect(copy()).toBeNull();
  expect(sent).toHaveLength(before);
});

test("a save that hangs does not trap the user", async () => {
  answerSave = () => new Promise(() => {});
  await startWriting();
  type("slow");
  await goElsewhere();
  expect(screen.queryByRole("dialog")).toBeNull();
  await wait(3_000);
  screen.getByRole("dialog");
});

test("writing still saves after discarding without leaving", async () => {
  answerSave = offline;
  await startWriting();
  type("gone");
  const answer = mayLeave();
  await wait(50);
  press("Discard changes");
  await expect(answer).resolves.toBe(true);
  answerSave = null;
  await wait(50);
  type("new");
  await wait(1_500);
  expect(stored).toBe("new");
});

test("links to new tabs and saved notes are left alone", async () => {
  await startWriting();
  await goElsewhere();
  expect(opened).toHaveBeenCalledTimes(1);
  type("x");
  fireEvent.click(screen.getByRole("link", { name: "Elsewhere" }), { ctrlKey: true });
  expect(opened).toHaveBeenCalledTimes(2);
  expect(sent).toEqual([]);
});

test("closing the tab asks only while something is not saved", async () => {
  const close = () => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };
  await startWriting();
  expect(close()).toBe(false);
  type("x");
  expect(close()).toBe(true);
  await wait(1_500);
  expect(close()).toBe(false);
});

test("Back asks as well, then goes to the same place", async () => {
  const traverseTo = vi.fn();
  const navigation = Object.assign(new EventTarget(), { traverseTo });
  vi.stubGlobal("navigation", navigation);
  const goBack = () => {
    const event = Object.assign(new Event("navigate", { cancelable: true }), {
      navigationType: "traverse",
      destination: { key: "previous" },
    });
    navigation.dispatchEvent(event);
    return event.defaultPrevented;
  };
  answerSave = offline;
  await startWriting();
  expect(goBack()).toBe(false);
  type("x");
  expect(goBack()).toBe(true);
  await wait(50);
  press("Discard changes");
  await wait(50);
  expect(traverseTo).toHaveBeenCalledWith("previous");
  expect(goBack()).toBe(false);
});

test("offers unsaved text the next time, and never puts it back by itself", async () => {
  stored = "old";
  answerSave = offline;
  const view = render(page(true));
  fireEvent.click(await screen.findByRole("button", { name: "Write" }));
  type("newer");
  view.rerender(page(false));
  await wait(50);
  answerSave = null;
  view.rerender(page(true));
  await screen.findByText("You have text here that wasn’t saved.");
  press("Write");
  expect(field().value).toBe("old");
  press("Restore it");
  expect(field().value).toBe("newer");
  await wait(1_500);
  expect(stored).toBe("newer");
  expect(copy()).toBeNull();
  expect(screen.queryByText("You have text here that wasn’t saved.")).toBeNull();
});

test("discarding found text keeps the saved note", async () => {
  sessionStorage.setItem("unsaved-note:me:t", "lost");
  sessionStorage.setItem("unsaved-note:other:t", "not yours");
  render(page(true));
  await screen.findByText("No note yet");
  press("Discard");
  expect(copy()).toBeNull();
  expect(readUnsavedNote("other", "t")).toBe("not yours");
  await wait(1_500);
  expect(sent).toEqual([]);
});

async function askToDelete() {
  fireEvent.keyDown(screen.getByRole("button", { name: "Actions for this note" }), {
    key: "Enter",
  });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Delete note" }));
  return within(await screen.findByRole("dialog", { name: "Delete this note?" }));
}

test("deletes the note after asking, and a new one can be started", async () => {
  stored = "old";
  render(page(true));
  await screen.findByRole("button", { name: "Preview" });
  const dialog = await askToDelete();
  dialog.getByText(/your note for Limits/);
  expect(deletions).toBe(0);
  fireEvent.click(dialog.getByRole("button", { name: "Delete note" }));
  await screen.findByText("No note yet");
  screen.getByText("Note deleted");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(stored).toBeNull();
  press("Write a note");
  expect(field().value).toBe("");
  type("fresh");
  await wait(1_500);
  expect(stored).toBe("fresh");
});

test("the note cannot be deleted while writing it", async () => {
  await startWriting();
  expect(screen.queryByRole("button", { name: "Actions for this note" })).toBeNull();
});

test("a save that is still running cannot bring a deleted note back", async () => {
  let finishSave = () => {};
  answerSave = () =>
    new Promise((resolve) => {
      finishSave = () => {
        stored = "slow";
        resolve(noteAnswer("slow"));
      };
    });
  await startWriting();
  type("slow");
  press("Preview");
  await wait(1_200);
  const dialog = await askToDelete();
  fireEvent.click(dialog.getByRole("button", { name: "Delete note" }));
  await wait(50);
  dialog.getByRole("button", { name: "Deleting…" });
  expect(deletions).toBe(0);
  finishSave();
  await screen.findByText("No note yet");
  await wait(2_000);
  expect(stored).toBeNull();
  expect(sent).toEqual(["slow"]);
});

test("a failed deletion keeps the text and can be tried again", async () => {
  answerSave = offline;
  answerDelete = offline;
  stored = "old";
  render(page(true));
  fireEvent.click(await screen.findByRole("button", { name: "Write" }));
  type("newer");
  await wait(1_200);
  press("Preview");
  const dialog = await askToDelete();
  fireEvent.click(dialog.getByRole("button", { name: "Delete note" }));
  await dialog.findByText("We couldn’t confirm this note was deleted");
  expect(copy()).toBe("newer");
  answerDelete = null;
  fireEvent.click(dialog.getByRole("button", { name: "Try again" }));
  await screen.findByText("No note yet");
  expect(stored).toBeNull();
  expect(copy()).toBeNull();
});
