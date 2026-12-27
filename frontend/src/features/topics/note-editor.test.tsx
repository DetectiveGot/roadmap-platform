import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DataProvider } from "@/lib/api/data-provider";
import { TopicNotes } from "./topic-notes";

/** What the fake backend holds, and every text it was sent. */
let stored: string | null;
let sent: string[];
/** Replaces the backend's next answers to a save. */
let answerSave: (() => Response | Promise<Response>) | null;

const time = "2020-01-05T00:00:00Z";
const refuse = (status: number, code: string) =>
  Response.json({ code, message: "" }, { status });
const noteAnswer = (content: string) =>
  Response.json({ topic_id: "t", content, created_at: time, updated_at: time });

beforeEach(() => {
  stored = null;
  sent = [];
  answerSave = null;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    if (request.method === "GET") {
      return stored === null ? refuse(404, "NOT_FOUND") : noteAnswer(stored);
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

const page = (open: boolean) => (
  <DataProvider>{open && <TopicNotes topicId="t" />}</DataProvider>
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
