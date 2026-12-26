import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConfirmationProvider } from "@/components/confirmation";
import { DataProvider } from "@/lib/api/data-provider";
import type { Topic } from "@/lib/api/topics";
import { ExplorerFrame } from "./explorer-frame";
import { setExplorerHidden } from "./explorer-visibility";
import { OpenBranchesProvider } from "./open-branches";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

const time = "2020-01-05T00:00:00Z";
const roadmap = {
  id: "r",
  title: "Machine learning",
  description: null,
  progress: 0,
  created_at: time,
  updated_at: time,
};

function topic(id: string, changes: Partial<Topic> = {}): Topic {
  return {
    id,
    roadmap_id: "r",
    parent_id: null,
    title: id,
    description: null,
    status: "not_started",
    progress: 0,
    available: true,
    created_at: time,
    updated_at: time,
    ...changes,
  };
}

const topics = [
  topic("Maths", { status: null }),
  topic("Limits", { parent_id: "Maths", status: "in_progress" }),
  topic("Models", { status: null, available: false }),
  topic("Trees", { parent_id: "Models", available: false }),
];

const stored = (path: string) =>
  path.endsWith("/topics")
    ? topics
    : path.endsWith("/dependencies")
      ? []
      : roadmap;
const failure = (status: number, code: string) =>
  Response.json({ code, message: "" }, { status });
let answer: (path: string) => Response | Promise<Response>;
let isPhone: boolean;

beforeEach(() => {
  isPhone = false;
  answer = (path) =>
    Response.json(stored(path));
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (url: string) => answer(new URL(url).pathname));
  vi.stubGlobal("matchMedia", () => ({ matches: isPhone }));
});
afterEach(() => {
  cleanup();
  setExplorerHidden(false);
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function page(selectedId?: string, isExplorerPage = true) {
  return (
    <DataProvider>
      <ConfirmationProvider>
        <OpenBranchesProvider
          roadmapId="r"
          selectedId={selectedId}
          isExplorerPage={isExplorerPage}
        >
          <ExplorerFrame roadmapId="r" selectedId={selectedId} topBar={null}>
            <input aria-label="Note" />
          </ExplorerFrame>
        </OpenBranchesProvider>
      </ConfirmationProvider>
    </DataProvider>
  );
}

const link = (name: string | RegExp) => screen.queryByRole("link", { name });
const branch = (name: string) =>
  screen.getByRole("button", { name: `Subtopics of ${name}` });
const explorer = () => screen.queryByRole("navigation", { name: "Topics" });
const pressShortcut = (
  target: Element = document.body,
  key: { key: string; code?: string } = { key: "b", code: "KeyB" },
) => fireEvent.keyDown(target, { ctrlKey: true, ...key });

test("opens the branch of the next topic to study", async () => {
  render(page());
  await screen.findByRole("link", { name: "Limits, In progress" });
  expect(link(/^Models, 0% learned, blocked$/)).not.toBeNull();
  expect(link(/^Trees/)).toBeNull();
});

test("opens the branch of the topic in the address instead", async () => {
  render(page("Trees"));
  const trees = await screen.findByRole("link", { name: /^Trees/ });
  expect(trees.getAttribute("aria-current")).toBe("page");
  expect(link(/^Limits/)).toBeNull();
});

test("keeps other branches as they are when moving to another topic", async () => {
  const { rerender } = render(page());
  await screen.findByRole("link", { name: /^Limits/ });
  rerender(page("Trees"));
  expect(link(/^Trees/)).not.toBeNull();
  expect(link(/^Limits/)).not.toBeNull();
  // Closing the selected topic's branch must not be undone.
  fireEvent.click(branch("Models"));
  expect(link(/^Trees/)).toBeNull();
  // Nor by visiting the graph and coming back.
  rerender(page(undefined, false));
  rerender(page("Trees"));
  expect(link(/^Trees/)).toBeNull();
});

test("hides with the shortcut, keeps open branches and remembers it", async () => {
  render(page("Trees"));
  await screen.findByRole("link", { name: /^Trees/ });
  branch("Models").focus();
  pressShortcut();
  expect(explorer()).toBeNull();
  expect(localStorage.getItem("explorer-hidden")).toBe("true");
  // Focus was inside the explorer, so it moves to the button that reopens it.
  const show = screen.getByRole("button", { name: "Show topics" });
  expect(document.activeElement).toBe(show);
  fireEvent.click(show);
  expect(link(/^Trees/)).not.toBeNull();
});

test("the shortcut works on a Thai keyboard but not while typing", async () => {
  render(page());
  await screen.findByRole("link", { name: /^Limits/ });
  pressShortcut(screen.getByLabelText("Note"));
  expect(explorer()).not.toBeNull();
  pressShortcut(document.body, { key: "ิ", code: "KeyB" });
  expect(explorer()).toBeNull();
});

test("the shortcut does nothing on a phone", async () => {
  isPhone = true;
  render(page());
  await screen.findByRole("link", { name: /^Limits/ });
  pressShortcut();
  expect(localStorage.getItem("explorer-hidden")).toBeNull();
});

test.each([
  [404, "NOT_FOUND"],
  [400, "INVALID_REQUEST"],
])("shows the unavailable page for a %s", async (status, code) => {
  answer = () => failure(status, code);
  render(page());
  await screen.findByText("This page isn’t available");
  expect(link("Go to my roadmaps")).not.toBeNull();
  // There is no explorer here to hide.
  pressShortcut();
  expect(localStorage.getItem("explorer-hidden")).toBeNull();
});

test("offers to try again when only the topics fail to load", async () => {
  answer = (path) =>
    path.endsWith("/topics")
      ? failure(500, "INTERNAL_ERROR")
      : Response.json(roadmap);
  render(page());
  await screen.findByText("This roadmap didn’t load");
  answer = (path) =>
    Response.json(stored(path));
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("link", { name: /^Limits/ });
});

test("keeps old data when reloading fails, but not once it is deleted", async () => {
  render(page());
  await screen.findByRole("link", { name: /^Limits/ });
  // Coming back to the tab after a minute loads everything again.
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
  answer = () => failure(500, "INTERNAL_ERROR");
  window.dispatchEvent(new Event("visibilitychange"));
  await screen.findByText("This roadmap may be out of date");
  expect(link(/^Limits/)).not.toBeNull();
  answer = () => failure(404, "NOT_FOUND");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("This page isn’t available");
  expect(link(/^Limits/)).toBeNull();
});
