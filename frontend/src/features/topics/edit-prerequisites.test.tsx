import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DataProvider } from "@/lib/api/data-provider";
import type { Dependency, LearningStatus, Topic } from "@/lib/api/topics";
import { TopicPrerequisites } from "./topic-prerequisites";

const time = "2020-01-05T00:00:00Z";
const topic = (
  id: string,
  parent_id: string | null,
  status: LearningStatus | null = "not_started",
): Topic => ({
  id,
  roadmap_id: "r",
  parent_id,
  title: id,
  description: null,
  status,
  progress: 0,
  available: true,
  created_at: time,
  updated_at: time,
});
const link = (prerequisite_id: string, dependent_id: string): Dependency => ({
  prerequisite_id,
  dependent_id,
  created_at: time,
});

const topics = [
  topic("Maths", null, null),
  topic("Algebra", "Maths", "completed"),
  topic("Limits", "Maths"),
  topic("Calculus", "Maths"),
  topic("Series", "Maths"),
  topic("Art", null),
  topic("Alone", "Art"),
];

/** What the fake backend has saved. */
let links: Dependency[];
/** Answers the next change instead of the backend. */
let intercept: (() => Promise<Response>) | null;
let changes: string[];

beforeEach(() => {
  links = [link("Algebra", "Limits"), link("Limits", "Calculus")];
  intercept = null;
  changes = [];
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (url: string, options?: RequestInit) => {
    const method = options?.method?.toUpperCase() ?? "GET";
    if (method === "GET") {
      return Response.json(url.endsWith("/dependencies") ? links : topics);
    }
    changes.push(method);
    if (intercept) {
      const answer = intercept;
      intercept = null;
      return answer();
    }
    if (method === "POST") {
      const body = JSON.parse(String(options?.body));
      links = [...links, link(body.prerequisite_id, body.dependent_id)];
      return Response.json(links.at(-1), { status: 201 });
    }
    const [needed, dependent] = url.split("/").slice(-2);
    links = links.filter(
      (item) => item.prerequisite_id !== needed || item.dependent_id !== dependent,
    );
    return new Response(null, { status: 204 });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function openDialog(id: string) {
  const opened = topics.find((item) => item.id === id);
  if (!opened) throw new Error(`No topic ${id}`);
  render(
    <DataProvider>
      <TopicPrerequisites inTab={false} topic={opened} topics={topics} />
    </DataProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Edit prerequisites" }));
  return within(await screen.findByRole("dialog", { name: `Prerequisites for ${id}` }));
}
const button = (name: string) => screen.findByRole("button", { name });
const press = async (name: string) => fireEvent.click(await button(name));
const refuse = (code: string) => async () =>
  Response.json({ code, message: "" }, { status: 409 });

test("offers only the topics beside this one, and explains a circle", async () => {
  const dialog = await openDialog("Limits");
  dialog.getByText("Only topics in Maths can be added");
  dialog.getByRole("button", { name: "Remove Algebra" });
  dialog.getByRole("button", { name: "Add Series" });
  dialog.getByText("Already depends on Limits");
  expect(dialog.queryByRole("button", { name: /Calculus/ })).toBeNull();
  expect(dialog.queryByText("Art")).toBeNull();
});

test("adds a topic at once and moves the focus with it", async () => {
  const dialog = await openDialog("Limits");
  await press("Add Series");
  const remove = await button("Remove Series");
  expect(links).toContainEqual(link("Series", "Limits"));
  expect(document.activeElement).toBe(remove);
  const needed = within(dialog.getByRole("region", { name: "Needed first" }));
  needed.getByText("Series");
});

test("a removed topic keeps its place and can be put back", async () => {
  const dialog = await openDialog("Limits");
  await press("Remove Algebra");
  await dialog.findByText("Algebra removed");
  expect(links).not.toContainEqual(link("Algebra", "Limits"));
  await waitFor(async () =>
    expect((await button("Undo Algebra")).getAttribute("aria-disabled")).toBe("false"),
  );
  // The second click of a double click on "Remove" lands here.
  fireEvent.click(await button("Undo Algebra"), { detail: 2 });
  expect(changes).toEqual(["DELETE"]);
  await press("Undo Algebra");
  await button("Remove Algebra");
  expect(changes).toEqual(["DELETE", "POST"]);
});

test("saves one change at a time and stays open meanwhile", async () => {
  const dialog = await openDialog("Limits");
  let answer: (response: Response) => void = () => {};
  intercept = () => new Promise((resolve) => (answer = resolve));
  await press("Add Series");
  await button("Adding… Series");
  await press("Remove Algebra");
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  expect(changes).toEqual(["POST"]);
  const done = dialog.getByRole<HTMLButtonElement>("button", { name: "Done" });
  expect(done.disabled).toBe(true);
  answer(Response.json({}, { status: 201 }));
  await waitFor(() => expect(done.disabled).toBe(false));
  fireEvent.click(done);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("explains a refusal and shows what another tab changed", async () => {
  const dialog = await openDialog("Limits");
  intercept = () => {
    links = [...links, link("Limits", "Series")];
    return refuse("DEPENDENCY_CYCLE")();
  };
  await press("Add Series");
  const notice = within(await dialog.findByRole("alert"));
  notice.getByText("Series wasn’t added");
  notice.getByText(/The list is now up to date/);
  expect(dialog.getAllByText("Already depends on Limits")).toHaveLength(2);
});

test("a lost connection can be tried again, also if it was saved", async () => {
  const dialog = await openDialog("Limits");
  intercept = () => Promise.reject(new TypeError("Failed to fetch"));
  await press("Add Series");
  await dialog.findByText("We couldn’t confirm Series was added");
  intercept = () => {
    links = [...links, link("Series", "Limits")];
    return refuse("DEPENDENCY_ALREADY_EXISTS")();
  };
  await press("Add Series");
  await button("Remove Series");
  expect(dialog.queryByRole("alert")).toBeNull();
});

test("says when there is nothing to add, and names the top level", async () => {
  const dialog = await openDialog("Alone");
  dialog.getByText("None yet");
  dialog.getByText("There are no other topics in Art yet.");
  cleanup();
  const top = await openDialog("Art");
  top.getByText("Only topics at the top level can be added");
  top.getByRole("button", { name: "Add Maths" });
});
