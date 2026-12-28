import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConfirmationProvider } from "@/components/confirmation";
import { DataProvider } from "@/lib/api/data-provider";
import type { Topic } from "@/lib/api/topics";
import { describeNeeds, RoadmapOverview } from "./roadmap-overview";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

const time = "2020-01-05T00:00:00Z";
const roadmap = {
  id: "r",
  title: "Machine learning",
  description: null,
  progress: 25,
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

const many = (count: number, name: string, changes?: Partial<Topic>) =>
  Array.from({ length: count }, (_, i) => topic(`${name} ${i + 1}`, changes));

let topics: Topic[];
let reasonFails: boolean;
let reasonsAsked: number;

beforeEach(() => {
  replace.mockReset();
  reasonFails = false;
  reasonsAsked = 0;
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    if (options.method === "DELETE") return new Response(null, { status: 204 });
    if (url.endsWith("/topics")) return Response.json(topics);
    if (!url.endsWith("/availability")) return Response.json(roadmap);
    reasonsAsked++;
    if (reasonFails) {
      return Response.json({ code: "INTERNAL_ERROR" }, { status: 500 });
    }
    return Response.json({
      available: false,
      unmet_prerequisites: [{ id: "m", title: "Maths", status: null }],
    });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function open() {
  render(
    <DataProvider>
      <ConfirmationProvider>
        <RoadmapOverview roadmapId="r" addTopicButton={null} />
      </ConfirmationProvider>
    </DataProvider>,
  );
  await screen.findByRole("heading", { name: "Machine learning" });
}

test("counts the topics and suggests what to study", async () => {
  topics = [
    topic("Maths", { status: null }),
    topic("Vectors", { parent_id: "Maths", status: "completed" }),
    topic("Limits", { parent_id: "Maths", status: "in_progress" }),
    topic("Logic"),
    topic("Sets", { status: "skipped" }),
  ];
  await open();
  expect(screen.getByText("1 of 4 topics learned")).toBeDefined();
  expect(screen.getByText("In progress in Maths")).toBeDefined();
  expect(screen.getByText("Not started, top level")).toBeDefined();
  expect(
    screen.getAllByRole("link").map((link) => link.textContent),
  ).toEqual(["Continue Limits", "Start Logic"]);
});

test("asks why only for blocked topics on screen, and shows ten more", async () => {
  topics = many(17, "Blocked", { available: false });
  await open();
  await screen.findAllByText("Needs Maths");
  expect(reasonsAsked).toBe(5);
  screen.getByText("Showing 5 of 17");
  fireEvent.click(screen.getByRole("button", { name: "Show more" }));
  screen.getByText("Showing 15 of 17");
  // Keyboard users continue at the first new topic.
  expect(document.activeElement?.textContent).toBe("Blocked 6");
  fireEvent.click(screen.getByRole("button", { name: "Show more" }));
  expect(screen.getAllByRole("link")).toHaveLength(17);
  expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
});

test("still links to a blocked topic when its reason fails to load", async () => {
  topics = [topic("Models", { available: false })];
  reasonFails = true;
  await open();
  await screen.findByText("Open to see what it needs");
  expect(
    screen.getByRole("link", { name: "Models" }).getAttribute("href"),
  ).toBe("/roadmaps/r/topics/Models");
});

test("says so when nothing is left to study", async () => {
  topics = [topic("Vectors", { status: "completed" })];
  await open();
  screen.getByText("Every topic is completed, already known or skipped.");
});

test("returns to My roadmaps after deleting", async () => {
  topics = [];
  await open();
  const menu = screen.getByRole("button", {
    name: "Actions for Machine learning",
  });
  fireEvent.keyDown(menu, { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: /^Delete/ }));
  fireEvent.click(await screen.findByRole("button", { name: /^Delete/ }));
  await screen.findByText("Machine learning deleted");
  expect(replace).toHaveBeenCalledWith("/roadmaps");
});

test("names at most two prerequisites", () => {
  expect(describeNeeds(["A"])).toBe("Needs A");
  expect(describeNeeds(["A", "B"])).toBe("Needs A and B");
  expect(describeNeeds(["A", "B", "C", "D"])).toBe("Needs A, B and 2 more");
});
