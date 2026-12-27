import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DataProvider } from "./data-provider";
import { type Note, useDeleteNote, useNote, useSaveNote } from "./notes";
import { useRoadmaps } from "./roadmaps";

const time = "2020-01-05T00:00:00Z";
const note = (content: string): Note => ({
  topic_id: "t",
  content,
  created_at: time,
  updated_at: time,
});
const refuse = (status: number, code: string) =>
  Response.json({ code, message: "" }, { status });

let sent: string[];
let loadNote: () => Response | Promise<Response>;
let answerChange: (body: unknown) => Response | Promise<Response>;

beforeEach(() => {
  sent = [];
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    const method = init?.method ?? "GET";
    sent.push(`${method} ${pathname}`);
    if (method !== "GET") {
      return answerChange(typeof init?.body === "string" && JSON.parse(init.body));
    }
    return pathname === "/roadmaps" ? Response.json([]) : loadNote();
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function open() {
  const { result } = renderHook(
    () => ({
      roadmaps: useRoadmaps(),
      note: useNote("t"),
      save: useSaveNote("t"),
      remove: useDeleteNote("t"),
    }),
    { wrapper: DataProvider },
  );
  await waitFor(() => {
    expect(result.current.roadmaps.isSuccess).toBe(true);
    expect(result.current.note.isPending).toBe(false);
  });
  sent = [];
  return result;
}

test("a topic without a note is not an error", async () => {
  loadNote = () => refuse(404, "NOT_FOUND");
  const page = await open();
  expect(page.current.note.data).toBeNull();
  expect(page.current.note.isError).toBe(false);
});

test("any other problem is an error, not an empty note", async () => {
  loadNote = () => refuse(500, "INTERNAL_ERROR");
  const page = await open();
  expect(page.current.note.isError).toBe(true);
});

test("saving keeps the new text and reloads only the roadmap list", async () => {
  loadNote = () => Response.json(note("old"));
  answerChange = (body) => {
    expect(body).toEqual({ content: "new" });
    return Response.json(note("new"));
  };
  const page = await open();
  await act(() => page.current.save.mutateAsync("new"));
  await waitFor(() => expect(page.current.note.data?.content).toBe("new"));
  expect(sent).toEqual(["PUT /topics/t/note", "GET /roadmaps"]);
});

test("a slow older load does not replace the saved text", async () => {
  loadNote = () => Response.json(note("old"));
  answerChange = () => Response.json(note("new"));
  const page = await open();
  let finishLoad: (answer: Response) => void = () => {};
  loadNote = () => new Promise((resolve) => (finishLoad = resolve));
  act(() => void page.current.note.refetch());
  await waitFor(() => expect(sent).toContain("GET /topics/t/note"));
  await act(() => page.current.save.mutateAsync("new"));
  await act(async () => finishLoad(Response.json(note("old"))));
  expect(page.current.note.data?.content).toBe("new");
});

test("a failed save is sent once and does not reload the note", async () => {
  loadNote = () => Response.json(note("old"));
  answerChange = () => Promise.reject(new TypeError("Failed to fetch"));
  const page = await open();
  await act(async () => {
    await expect(page.current.save.mutateAsync("new")).rejects.toMatchObject({
      code: "NETWORK_ERROR",
    });
  });
  expect(sent).toEqual(["PUT /topics/t/note", "GET /roadmaps"]);
  // It may have been saved after all, so it loads the next time it opens.
  await waitFor(() => expect(page.current.note.isStale).toBe(true));
});

test("a note that is too long is refused before it is sent", async () => {
  loadNote = () => Response.json(note("old"));
  answerChange = () => Response.json(note("saved"));
  const page = await open();
  const limit = 4 * 1024 * 1024 - '{"content":""}'.length;
  await act(() => page.current.save.mutateAsync("a".repeat(limit)));
  sent = [];
  await act(async () => {
    await expect(
      page.current.save.mutateAsync("a".repeat(limit + 1)),
    ).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
    // Counted in bytes: these letters take three each.
    await expect(
      page.current.save.mutateAsync("数".repeat(limit / 2)),
    ).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
  });
  expect(sent.filter((line) => line.startsWith("PUT"))).toEqual([]);
});

test("deleting a note that is already gone counts as deleted", async () => {
  loadNote = () => Response.json(note("old"));
  answerChange = () => refuse(404, "NOT_FOUND");
  const page = await open();
  await act(() => page.current.remove.mutateAsync());
  await waitFor(() => expect(page.current.note.data).toBeNull());
});
