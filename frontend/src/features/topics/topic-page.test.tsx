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
import type { Dependency, LearningStatus, Topic } from "@/lib/api/topics";
import { FakeAccount } from "@/lib/fake-account";
import { OpenBranchesProvider } from "./open-branches";
import { TopicActionsProvider } from "./topic-actions";
import { TopicPage } from "./topic-page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const time = "2020-01-05T00:00:00Z";
const topic = (
  id: string,
  parent_id: string | null,
  status: LearningStatus | null,
  more: Partial<Topic> = {},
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
  ...more,
});
const link = (prerequisite_id: string, dependent_id: string): Dependency => ({
  prerequisite_id,
  dependent_id,
  created_at: time,
});

const topics = [
  topic("Maths", null, null, { progress: 33.3 }),
  topic("Algebra", "Maths", "completed"),
  topic("Limits", "Maths", "in_progress"),
  topic("Calculus", "Maths", "not_started", { available: false }),
  topic("Models", null, null, { available: false }),
  topic("Trees", "Models", "not_started", { available: false }),
];
const links = [
  link("Algebra", "Limits"),
  link("Limits", "Calculus"),
  link("Maths", "Models"),
];

type Unmet = { id: string; title: string; status: LearningStatus | null };
let unmet: Unmet[];
/** Requests whose address ends like this fail. */
let broken: string[];
let resources: object[];
/** Whether the window is as narrow as a phone, and what listens to that. */
let phone: boolean;
let listeners: Set<() => void>;

beforeEach(() => {
  unmet = [];
  broken = [];
  resources = [];
  phone = false;
  listeners = new Set();
  vi.stubGlobal("matchMedia", () => ({
    matches: phone,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) =>
      listeners.delete(listener),
  }));
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (url: string) => {
    if (broken.some((end) => url.endsWith(end))) {
      return Response.json({ code: "INTERNAL_ERROR", message: "" }, { status: 500 });
    }
    if (url.endsWith("/topics")) return Response.json(topics);
    if (url.endsWith("/note")) {
      return Response.json({ code: "NOT_FOUND", message: "" }, { status: 404 });
    }
    if (url.endsWith("/resources")) return Response.json(resources);
    if (url.endsWith("/dependencies")) return Response.json(links);
    if (url.endsWith("/availability")) {
      return Response.json({ available: false, unmet_prerequisites: unmet });
    }
    return Response.json({
      id: "r",
      title: "Machine learning",
      description: null,
      progress: 0,
      created_at: time,
      updated_at: time,
    });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function open(id: string) {
  render(
    <FakeAccount>
      <DataProvider>
        <ConfirmationProvider>
          <OpenBranchesProvider roadmapId="r" selectedId={id}>
            <TopicActionsProvider roadmapId="r" selectedId={id} onCheckTopics={() => {}}>
              <TopicPage roadmapId="r" topicId={id} />
            </TopicActionsProvider>
          </OpenBranchesProvider>
        </ConfirmationProvider>
      </DataProvider>
    </FakeAccount>,
  );
  await screen.findByRole("heading", { name: id, level: 1 });
}
/** The part of the page under this heading. */
const part = async (name: string | RegExp) =>
  within(await screen.findByRole("region", { name }));

test("lists what a topic needs and what needs it, with links", async () => {
  await open("Limits");
  const needs = await part("Prerequisites");
  const algebra = await needs.findByRole("link", { name: "Algebra" });
  expect(algebra.getAttribute("href")).toBe("/roadmaps/r/topics/Algebra");
  needs.getByText("Completed");
  (await part("Needed for")).getByRole("link", { name: "Calculus" });
  expect(screen.queryByRole("region", { name: /^Blocked/ })).toBeNull();
});

test("only says you can start when nothing blocks the topic", async () => {
  await open("Algebra");
  await (await part("Prerequisites")).findByText("None. You can start here.");
  cleanup();
  // Trees needs nothing itself, but its parent needs Maths.
  unmet = [{ id: "Maths", title: "Maths", status: null }];
  await open("Trees");
  await (await part("Prerequisites")).findByText("None yet");
});

test("one topic in the way is named and linked", async () => {
  unmet = [{ id: "Limits", title: "Limits", status: "in_progress" }];
  await open("Calculus");
  const card = await part("Blocked by Limits");
  const link = card.getByRole("link", { name: "Open Limits" });
  expect(link.getAttribute("href")).toBe("/roadmaps/r/topics/Limits");
});

test("several topics in the way are a list that starts with five", async () => {
  unmet = [
    { id: "Maths", title: "Maths", status: null },
    ...Array.from({ length: 6 }, (_, index) => ({
      id: `T${index}`,
      title: `T${index}`,
      status: "not_started" as const,
    })),
  ];
  await open("Trees");
  const card = await part("Blocked by 7 topics");
  card.getByText("33% learned");
  expect(card.getAllByRole("link")).toHaveLength(5);
  fireEvent.click(card.getByRole("button", { name: "Show more" }));
  expect(card.getAllByRole("link")).toHaveLength(7);
  expect(document.activeElement?.textContent).toBe("T4");
});

test("each part that fails to load can be tried again by itself", async () => {
  broken = ["/availability", "/dependencies"];
  unmet = [{ id: "Limits", title: "Limits", status: "in_progress" }];
  await open("Calculus");
  await (await part("Blocked")).findByText(/^We couldn’t load what this topic needs/);
  await (await part("Prerequisites")).findByText("Prerequisites didn’t load.");
  broken = [];
  fireEvent.click((await part("Blocked")).getByRole("button", { name: "Try again" }));
  await part("Blocked by Limits");
  const needs = await part("Prerequisites");
  fireEvent.click(needs.getByRole("button", { name: "Try again" }));
  await (await part("Prerequisites")).findByRole("link", { name: "Limits" });
});

test("a parent lists only its own subtopics", async () => {
  await open("Maths");
  const subtopics = await part("Subtopics");
  const names = subtopics.getAllByRole("link").map((item) => item.textContent);
  expect(names).toEqual(["Algebra", "Limits", "Calculus"]);
  fireEvent.click(subtopics.getByRole("button", { name: "Add subtopic" }));
  await screen.findByRole("dialog", { name: "Add subtopic" });
});

const openTab = (name: string) =>
  fireEvent.click(screen.getByRole("tab", { name }));

test("wider screens show everything without tabs", async () => {
  await open("Limits");
  await part("Prerequisites");
  await part("Resources");
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.queryByRole("tabpanel")).toBeNull();
});

test("phones show one tab at a time", async () => {
  phone = true;
  resources = [
    {
      id: "1",
      topic_id: "Limits",
      title: "Guide",
      url: "https://example.org",
      created_at: time,
      updated_at: time,
    },
  ];
  await open("Limits");
  screen.getByRole("tabpanel", { name: "Notes" });
  await screen.findByText("No note yet");
  expect(screen.queryByRole("region", { name: "Needed first" })).toBeNull();
  openTab("Prerequisites");
  screen.getByRole("tabpanel", { name: "Prerequisites" });
  await (await part("Needed first")).findByRole("link", { name: "Algebra" });
  expect(screen.queryByRole("region", { name: "1 resource" })).toBeNull();
  openTab("Resources");
  (await part("1 resource")).getByRole("link", { name: /^Guide/ });
  expect(screen.queryByRole("region", { name: "Needed first" })).toBeNull();
});

test("an empty resources tab offers to add the first one", async () => {
  phone = true;
  await open("Limits");
  openTab("Resources");
  await screen.findByRole("heading", { name: "No resources yet" });
  fireEvent.click(screen.getByRole("button", { name: "Add resource" }));
  await screen.findByRole("dialog", { name: "Add resource" });
});

test("a tab that fails to load can be tried again", async () => {
  phone = true;
  broken = ["/dependencies", "/resources"];
  await open("Limits");
  openTab("Prerequisites");
  const failed = await part("Prerequisites didn’t load");
  openTab("Resources");
  const resourcesFailed = await part("Resources didn’t load");
  broken = [];
  fireEvent.click(resourcesFailed.getByRole("button", { name: "Try again" }));
  await screen.findByRole("heading", { name: "No resources yet" });
  openTab("Prerequisites");
  fireEvent.click(failed.getByRole("button", { name: "Try again" }));
  await part("Needed first");
});

test("changing tabs or turning the phone keeps what is being written", async () => {
  phone = true;
  await open("Maths");
  await part("Subtopics");
  fireEvent.click(await screen.findByRole("button", { name: "Write a note" }));
  const field = screen.getByRole<HTMLTextAreaElement>("textbox");
  fireEvent.change(field, { target: { value: "Half a thought" } });
  openTab("Resources");
  expect(screen.queryByRole("textbox")).toBeNull();
  openTab("Notes");
  phone = false;
  act(() => listeners.forEach((listener) => listener()));
  expect(screen.getByRole("textbox")).toBe(field);
  expect(field.value).toBe("Half a thought");
});

test("turning a phone sideways keeps an open form", async () => {
  phone = true;
  await open("Limits");
  openTab("Resources");
  fireEvent.click(await screen.findByRole("button", { name: "Add resource" }));
  fireEvent.change(await screen.findByLabelText("Title"), {
    target: { value: "Guide" },
  });
  phone = false;
  act(() => listeners.forEach((listener) => listener()));
  expect(screen.getByLabelText<HTMLInputElement>("Title").value).toBe("Guide");
});
