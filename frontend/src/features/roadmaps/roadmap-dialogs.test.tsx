import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConfirmationProvider } from "@/components/confirmation";
import { DataProvider } from "@/lib/api/data-provider";
import type { Roadmap } from "@/lib/api/roadmaps";
import { RoadmapList } from "./roadmap-list";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const time = new Date(2020, 0, 5).toISOString();
const botany: Roadmap = {
  id: "botany",
  title: "Field botany",
  description: "Plants",
  progress: 0,
  created_at: time,
  updated_at: time,
};

/** What the backend has stored, and how it answers the next change. */
let saved: Roadmap[];
let answerChange: () => Response | Promise<Response>;
let changes: { method: string; path: string; body: unknown }[];
let listLoads: number;
let listFails: boolean;

const loseConnection = () => Promise.reject(new TypeError("Failed to fetch"));

beforeEach(async () => {
  saved = [botany];
  changes = [];
  listLoads = 0;
  listFails = false;
  push.mockReset();
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    if (options.method === "GET") {
      listLoads++;
      if (listFails) return loseConnection();
      return Response.json(saved);
    }
    changes.push({
      method: options.method ?? "",
      path: new URL(url).pathname,
      body: options.body ? JSON.parse(String(options.body)) : undefined,
    });
    return answerChange();
  });
  render(
    <DataProvider>
      <ConfirmationProvider>
        <RoadmapList />
      </ConfirmationProvider>
    </DataProvider>,
  );
  await screen.findByText("Field botany");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const field = (name: RegExp) => screen.getByRole<HTMLInputElement>("textbox", { name });
const type = (name: RegExp, value: string) =>
  fireEvent.change(field(name), { target: { value } });
const dialogClosed = () =>
  vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

async function choose(action: string) {
  fireEvent.keyDown(
    screen.getByRole("button", { name: "Actions for Field botany" }),
    { key: "Enter" },
  );
  fireEvent.click(await screen.findByRole("menuitem", { name: action }));
  await screen.findByRole("dialog");
}

test("creates a roadmap and opens it", async () => {
  answerChange = () => Response.json({ ...botany, id: "new" }, { status: 201 });
  press("Create roadmap");
  type(/^Title/, "  Night sky ");
  type(/^Description/, "  ");
  press("Create roadmap");
  await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/roadmaps/new"));
  expect(changes).toEqual([
    {
      method: "POST",
      path: "/roadmaps",
      body: { title: "Night sky", description: null },
    },
  ]);
});

test("two presses at once create one roadmap", async () => {
  answerChange = () => Response.json({ ...botany, id: "new" }, { status: 201 });
  press("Create roadmap");
  type(/^Title/, "Night sky");
  const form = screen.getByRole("dialog").querySelector("form")!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  await vi.waitFor(() => expect(push).toHaveBeenCalled());
  expect(changes).toHaveLength(1);
});

test("asks for a title before sending anything", () => {
  press("Create roadmap");
  type(/^Title/, "   ");
  press("Create roadmap");
  expect(screen.getByText("Enter a title")).toBeDefined();
  expect(document.activeElement).toBe(field(/^Title/));
  expect(changes).toEqual([]);
});

test("cannot be sent twice or cancelled while saving", async () => {
  const { promise, resolve: finish } = Promise.withResolvers<Response>();
  answerChange = () => promise;
  press("Create roadmap");
  type(/^Title/, "Night sky");
  press("Create roadmap");
  const saving = await screen.findByRole<HTMLButtonElement>("button", {
    name: "Saving…",
  });
  expect(saving.disabled).toBe(true);
  expect(
    screen.getByRole<HTMLButtonElement>("button", { name: "Cancel" }).disabled,
  ).toBe(true);
  fireEvent.submit(saving.closest("form")!);
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(screen.getByRole("dialog")).toBeDefined();
  expect(changes).toHaveLength(1);
  finish(Response.json({ ...botany, id: "new" }, { status: 201 }));
  await vi.waitFor(() => expect(push).toHaveBeenCalled());
});

test("keeps the text while the user checks whether a lost create was saved", async () => {
  answerChange = loseConnection;
  press("Create roadmap");
  type(/^Title/, "Night sky");
  press("Create roadmap");
  await screen.findByText("We couldn’t confirm your roadmap was created");
  expect(changes).toHaveLength(1);

  const loadsBefore = listLoads;
  press("Check my list");
  await dialogClosed();
  await vi.waitFor(() => expect(listLoads).toBeGreaterThan(loadsBefore));

  press("Create roadmap");
  expect(field(/^Title/).value).toBe("Night sky");
  // Cancelling is different: that text is not wanted any more.
  press("Cancel");
  await dialogClosed();
  press("Create roadmap");
  expect(field(/^Title/).value).toBe("");
});

test("says it was not created when the backend refused", async () => {
  answerChange = () =>
    Response.json({ code: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  press("Create roadmap");
  type(/^Title/, "Night sky");
  press("Create roadmap");
  await screen.findByText("We couldn’t create your roadmap");
  expect(field(/^Title/).value).toBe("Night sky");
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDefined();
});

test("edits a roadmap, and saves again after a lost connection", async () => {
  await choose("Edit roadmap");
  expect(field(/^Description/).value).toBe("Plants");
  type(/^Title/, "Trees");
  answerChange = loseConnection;
  press("Save changes");
  await screen.findByText("We couldn’t confirm your changes were saved");

  answerChange = () => {
    saved = [{ ...botany, title: "Trees" }];
    return Response.json(saved[0]);
  };
  press("Save again");
  await dialogClosed();
  await screen.findByText("Trees");
  // The description was never edited here, so it is never sent.
  expect(changes[1]).toEqual({
    method: "PATCH",
    path: "/roadmaps/botany",
    body: { title: "Trees" },
  });
});

test("sends a title changed back after a try that may have been saved", async () => {
  await choose("Edit roadmap");
  type(/^Title/, "Trees");
  answerChange = loseConnection;
  press("Save changes");
  await screen.findByText("We couldn’t confirm your changes were saved");
  type(/^Title/, botany.title);
  answerChange = () => Response.json(botany);
  press("Save again");
  await dialogClosed();
  expect(changes[1].body).toEqual({ title: botany.title });
});

test("does not undo a description that reloads while the form is open", async () => {
  await choose("Edit roadmap");
  type(/^Title/, "Trees");
  saved = [{ ...botany, title: "Reloaded", description: "From another tab" }];
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
  window.dispatchEvent(new Event("visibilitychange"));
  await screen.findByText("Reloaded");
  answerChange = () => Response.json({ ...saved[0], title: "Trees" });
  press("Save changes");
  await dialogClosed();
  expect(changes.map((change) => change.body)).toEqual([{ title: "Trees" }]);
});

test("sends only the field that changed, then loads the list again", async () => {
  await choose("Edit roadmap");
  type(/^Title/, "Trees");
  // Meanwhile, another tab changed the description.
  const stored = { ...botany, title: "Trees", description: "From another tab" };
  answerChange = () => {
    saved = [stored, { ...botany, id: "other", title: "Added elsewhere" }];
    return Response.json(stored);
  };
  press("Save changes");
  await dialogClosed();
  await screen.findByText("Added elsewhere");
  expect(changes.map((change) => change.body)).toEqual([{ title: "Trees" }]);
});

test("moves an edited roadmap to the top, even if reloading fails", async () => {
  cleanup();
  saved = [{ ...botany, id: "newer", title: "Newer" }, botany];
  render(
    <DataProvider>
      <ConfirmationProvider>
        <RoadmapList />
      </ConfirmationProvider>
    </DataProvider>,
  );
  await screen.findByText("Newer");
  await choose("Edit roadmap");
  type(/^Title/, "Trees");
  answerChange = () => {
    saved = [];
    listFails = true;
    return Response.json({
      ...botany,
      title: "Trees",
      updated_at: new Date(2020, 0, 6).toISOString(),
    });
  };
  press("Save changes");
  await dialogClosed();
  await screen.findByRole("heading", { name: "Trees" });
  // Its row became the large card, so the button that opened the menu is gone.
  await vi.waitFor(() =>
    expect(document.activeElement?.textContent).toBe("My roadmaps"),
  );
});

test("closes without sending anything when nothing changed", async () => {
  await choose("Edit roadmap");
  press("Save changes");
  await dialogClosed();
  expect(changes).toEqual([]);
});

test("returns focus to the menu button after closing a dialog", async () => {
  await choose("Edit roadmap");
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  await dialogClosed();
  await vi.waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Actions for Field botany" }),
    ),
  );
});

test("deletes only after confirming, and treats already gone as deleted", async () => {
  await choose("Delete roadmap");
  expect(changes).toEqual([]);
  answerChange = loseConnection;
  press("Delete roadmap");
  await screen.findByText("We couldn’t confirm this roadmap was deleted");

  answerChange = () => {
    saved = [];
    return Response.json({ code: "NOT_FOUND" }, { status: 404 });
  };
  press("Try again");
  await screen.findByText("Field botany deleted");
  await screen.findByText("Create your first roadmap");
  expect(changes.map(({ method, path }) => `${method} ${path}`)).toEqual([
    "DELETE /roadmaps/botany",
    "DELETE /roadmaps/botany",
  ]);
  expect(screen.queryByRole("dialog")).toBeNull();
  await vi.waitFor(() =>
    expect(document.activeElement?.textContent).toBe("My roadmaps"),
  );
});
