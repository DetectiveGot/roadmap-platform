import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DataProvider } from "@/lib/api/data-provider";
import type { Topic } from "@/lib/api/topics";
import { type ArrangeInput, arrange } from "./arrange";
import { GraphFrame } from "./graph-frame";

const time = "2020-01-05T00:00:00Z";
const roadmap = {
  id: "r",
  title: "Machine learning",
  description: null,
  progress: 0,
  created_at: time,
  updated_at: time,
};
const topic = (id: string, changes: Partial<Topic> = {}): Topic => ({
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
});
const link = (prerequisite_id: string, dependent_id: string) => ({
  prerequisite_id,
  dependent_id,
  created_at: time,
});

let topics: Topic[];
let links: ReturnType<typeof link>[];
let unmet: { id: string; title: string; status: null }[];
let failing: string | null;
let canArrange: boolean;
let isPhone: boolean;
let requests: string[];

/** Arranges at once, because the test browser has no background workers. */
class TestWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage(input: ArrangeInput) {
    queueMicrotask(() => {
      if (canArrange) this.onmessage?.({ data: arrange(input) });
      else this.onerror?.();
    });
  }
  terminate() {}
}

beforeEach(() => {
  topics = [
    topic("Maths", { status: null, progress: 50 }),
    topic("Limits", { parent_id: "Maths", status: "completed" }),
    topic("Vectors", { parent_id: "Maths" }),
    topic("Models", { available: false }),
  ];
  links = [link("Maths", "Models")];
  unmet = [];
  failing = null;
  canArrange = true;
  isPhone = false;
  requests = [];
  // Next.js follows these two, so the test page has to as well.
  for (const name of ["pushState", "replaceState"] as const) {
    const change = window.history[name].bind(window.history);
    vi.spyOn(window.history, name).mockImplementation((...step) => {
      change(...step);
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
  }
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (url: string) => {
    requests.push(url);
    if (failing && url.endsWith(failing)) {
      return Response.json({ code: "NOT_FOUND", message: "" }, { status: 404 });
    }
    return Response.json(
      url.endsWith("/topics")
        ? topics
        : url.endsWith("/dependencies")
          ? links
          : url.endsWith("/availability")
            ? { available: false, unmet_prerequisites: unmet }
          : roadmap,
    );
  });
  // A desktop where the user asked for less motion, so nothing is animated.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduced-motion") || isPhone,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal("Worker", TestWorker);
  // Like a real browser, this reports every element once at the start. React Flow
  // then measures the cards, and arrows without a place to attach disappear.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private report: (entries: { target: Element }[]) => void) {}
      observe(target: Element) {
        queueMicrotask(() => act(() => this.report([{ target }])));
      }
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "DOMMatrixReadOnly",
    class {
      m22 = 1;
    },
  );
  // The test browser has no layout. Cards have their own size, and everything
  // else has the size of the window.
  for (const [names, side, size] of [
    [["clientWidth", "offsetWidth"], "width", 1440],
    [["clientHeight", "offsetHeight"], "height", 900],
  ] as const) {
    for (const name of names) {
      vi.spyOn(HTMLElement.prototype, name, "get").mockImplementation(
        function (this: HTMLElement) {
          const own = this.style[side];
          return own.endsWith("px") ? parseInt(own) : size;
        },
      );
    }
  }
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function Page() {
  const search = new URLSearchParams(
    useSyncExternalStore(
      (onChange) => {
        window.addEventListener("popstate", onChange);
        return () => window.removeEventListener("popstate", onChange);
      },
      () => window.location.search,
    ),
  );
  return (
    <GraphFrame
      roadmapId="r"
      address={{
        topic: search.get("topic"),
        group: search.get("group"),
        details: search.get("details"),
      }}
      topBar={null}
      accountMenu={null}
      topicsButton={<button>Topics</button>}
      addTopicButton={<button>Add topic</button>}
      renderStatusMenu={({ status }) => <button>Status: {status}</button>}
      renderBlockedCard={({ title }) => <p>What {title} needs</p>}
    />
  );
}

function open(address: Record<string, string> = {}) {
  const search = new URLSearchParams(address).toString();
  window.history.replaceState(null, "", `/roadmaps/r/graph?${search}`);
  render(
    <DataProvider>
      <Page />
    </DataProvider>,
  );
}
const graph = () => screen.findByRole("application");

test("shows the top level with statuses, blocked topics and arrows", async () => {
  open();
  const canvas = within(await graph());
  expect(await canvas.findByText("1 of 2 learned")).toBeDefined();
  expect(canvas.getByText("Available")).toBeDefined();
  expect(canvas.getByText("Blocked")).toBeDefined();
  expect(canvas.queryByText("Limits")).toBeNull();
  expect(canvas.getByText("2 topics, 1 dependency")).toBeDefined();
  // Wait for the measuring, which must not remove the arrow.
  await act(() => new Promise((done) => setTimeout(done, 50)));
  expect(document.querySelectorAll(".react-flow__edge-path")).toHaveLength(1);
});

test("shows the group of the topic you came from", async () => {
  open({ topic: "Limits" });
  const canvas = within(await graph());
  expect(await canvas.findByText("Vectors")).toBeDefined();
  expect(canvas.queryByText("Models")).toBeNull();
  expect(canvas.getByText("2 topics, no dependencies")).toBeDefined();
  // Going back opens the same topic.
  const explorer = screen.getByRole("link", { name: "Explorer" });
  expect(explorer.getAttribute("href")).toBe("/roadmaps/r/topics/Limits");
});

test("offers to add a topic to an empty roadmap", async () => {
  topics = [];
  links = [];
  open();
  expect(await screen.findByText("No topics yet")).toBeDefined();
  expect(screen.getByRole("button", { name: "Add topic" })).toBeDefined();
});

test("explains when the graph can’t be arranged, and tries again", async () => {
  canArrange = false;
  open();
  expect(
    await screen.findByText("The graph couldn’t be arranged"),
  ).toBeDefined();
  expect(
    screen.getByRole("link", { name: "Open Explorer" }).getAttribute("href"),
  ).toBe("/roadmaps/r");
  canArrange = true;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await graph()).toBeDefined();
});

test("says so when the topic in the address is gone", async () => {
  open({ topic: "deleted" });
  expect(await screen.findByText("This topic isn’t available")).toBeDefined();
});

test("a roadmap that is gone replaces the page", async () => {
  failing = "/roadmaps/r";
  open();
  expect(await screen.findByText("This page isn’t available")).toBeDefined();
});

test("zooming out shows icons with the name for screen readers", async () => {
  open();
  await graph();
  const zoomOut = screen.getByRole("button", { name: "Zoom out" });
  for (let press = 0; press < 10; press++) fireEvent.click(zoomOut);
  await waitFor(() => {
    // Icons only.
    expect(screen.queryByText("Models")).toBeNull();
  });
  const models = screen.getByRole("button", {
    name: "Models · Not started · Blocked",
  });
  // Reaching it with the keyboard shows its name.
  act(() => models.focus());
  expect(await screen.findByText("Models")).toBeDefined();
  expect(zoomOut.getAttribute("aria-disabled")).toBe("true");
});

const card = async (title: string) =>
  within(await graph()).findByText(title, { selector: "p" });
const arrowheads = () =>
  [...document.querySelectorAll(".react-flow__edge-path")].map((arrow) =>
    arrow.getAttribute("marker-end"),
  );

test("selecting a topic opens its details and marks what it is linked to", async () => {
  topics.push(topic("Graphs", { parent_id: "Maths" }));
  links.push(link("Limits", "Vectors"), link("Vectors", "Graphs"));
  open({ group: "Maths" });
  const steps = window.history.length;
  fireEvent.click(await card("Vectors"));

  const details = within(
    await screen.findByRole("complementary", { name: "Topic details" }),
  );
  expect(details.getByRole("heading", { name: "Vectors" })).toBeDefined();
  expect(details.getByText("Status: not_started")).toBeDefined();
  expect(details.getByText("Available")).toBeDefined();
  const list = (name: string) =>
    within(details.getByRole("region", { name })).getByRole("listitem")
      .textContent;
  expect(list("Prerequisites")).toBe("LimitsCompleted");
  expect(list("Needed for")).toBe("GraphsNot started");
  expect(
    details.getByRole("link", { name: "Open topic" }).getAttribute("href"),
  ).toBe("/roadmaps/r/topics/Vectors");
  expect(details.queryByText("Open subtopics")).toBeNull();

  const canvas = within(await graph());
  expect(canvas.getByText("Prerequisite")).toBeDefined();
  expect(canvas.getByText("Needed for")).toBeDefined();
  expect(arrowheads()).toEqual([
    "url('#graph-arrowhead-marked')",
    "url('#graph-arrowhead-marked')",
  ]);
  // Back must not replay every click.
  expect(window.location.search).toBe("?topic=Vectors");
  expect(window.history.length).toBe(steps);

  fireEvent.click(details.getByRole("button", { name: "Close details" }));
  expect(window.location.search).toBe("?group=Maths");
  expect(screen.queryByRole("complementary")).toBeNull();
  expect(canvas.queryByText("Prerequisite")).toBeNull();
});

test("the details of a blocked topic say what it needs", async () => {
  open({ topic: "Models" });
  expect(await screen.findByText("What Models needs")).toBeDefined();
  expect(screen.queryByText("Open subtopics")).toBeNull();
});

test("a topic with subtopics shows its progress and opens them", async () => {
  open({ topic: "Maths" });
  const details = within(await screen.findByRole("complementary"));
  expect(details.getByText("50% learned")).toBeDefined();
  expect(details.queryByText(/^Status/)).toBeNull();
  expect(
    details.getByRole("link", { name: "Open subtopics" }).getAttribute("href"),
  ).toBe("/roadmaps/r/graph?group=Maths");
});

test("on phones, Back closes the details and the topic stays marked", async () => {
  isPhone = true;
  open({ topic: "Models" });
  // Coming from Explorer only marks the topic.
  expect(await card("Prerequisite")).toBeDefined();
  expect(screen.queryByRole("dialog")).toBeNull();

  fireEvent.click(await card("Maths"));
  const details = await screen.findByRole("dialog", { name: "Maths" });
  expect(window.location.search).toBe("?topic=Maths&details=open");
  fireEvent.click(within(details).getByRole("button", { name: "Back to graph" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(window.location.search).toBe("?topic=Maths");
  expect(await card("Needed for")).toBeDefined();
});

test("phones show the level above the graph, with a way back up", async () => {
  isPhone = true;
  open();
  expect(await screen.findByRole("heading", { name: "Machine learning" })).toBeDefined();
  expect(screen.getByText("Top level, 2 topics")).toBeDefined();
  expect(screen.getByRole("button", { name: "Topics" })).toBeDefined();
  expect(screen.queryByRole("link", { name: /^Back to/ })).toBeNull();
  const link = await screen.findByRole("link", { name: "Subtopics of Maths" });
  expect(link.textContent).toBe("Open subtopics");
  expect(link.getAttribute("href")).toBe("/roadmaps/r/graph?group=Maths");
  expect(screen.getByText("1 of 2 learned")).toBeDefined();
  cleanup();

  topics[0].available = false;
  unmet = [{ id: "x", title: "Logic", status: null }];
  open({ group: "Maths" });
  expect(await screen.findByRole("heading", { name: "Maths" })).toBeDefined();
  expect(screen.getByText("2 topics")).toBeDefined();
  expect(
    await screen.findByText("This group is blocked until Logic is finished"),
  ).toBeDefined();
  expect(
    screen.getByRole("link", { name: "Back to Machine learning" }).getAttribute("href"),
  ).toBe("/roadmaps/r/graph");
});

test("on phones, a large group says that there is more to see", async () => {
  isPhone = true;
  topics = Array.from({ length: 9 }, (_, index) => topic(`T${index}`));
  links = [];
  open();
  expect(
    await screen.findByText("Top level, 9 topics. Drag to see more."),
  ).toBeDefined();
});

test("details opened from an address close without leaving the page", async () => {
  isPhone = true;
  open({ topic: "Maths", details: "open" });
  fireEvent.click(await screen.findByRole("button", { name: "Back to graph" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(window.location.search).toBe("?topic=Maths");
});

test("reloads once when a link names a topic that is gone, then says so", async () => {
  links.push(link("deleted", "Models"));
  open();
  expect(
    await screen.findByText("This roadmap may be out of date"),
  ).toBeDefined();
  const loads = requests.filter((url) => url.endsWith("/dependencies"));
  expect(loads).toHaveLength(2);
  // The graph still works without that link.
  expect(await card("Models")).toBeDefined();
  links.pop();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => {
    expect(screen.queryByText("This roadmap may be out of date")).toBeNull();
  });
});

const cardButton = (name: RegExp) => screen.findByRole("button", { name });
const press = (key: string) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key });

test("arrow keys move between topics, and Tab stops at one", async () => {
  open();
  const maths = await cardButton(/^Maths/);
  const models = await cardButton(/^Models/);
  expect([maths.tabIndex, models.tabIndex]).toEqual([0, -1]);

  act(() => maths.focus());
  press("ArrowRight");
  await waitFor(() => expect(document.activeElement).toBe(models));
  expect([maths.tabIndex, models.tabIndex]).toEqual([-1, 0]);
  // There is nothing further, so it stays.
  press("ArrowRight");
  expect(document.activeElement).toBe(models);
  // Moving does not select. Enter does, which browsers send as a click.
  expect(window.location.search).toBe("");
  fireEvent.click(models);
  const details = within(await screen.findByRole("complementary"));
  fireEvent.click(details.getByRole("button", { name: "Close details" }));
  expect(document.activeElement).toBe(models);
});

test("cards and the location lead to the other levels", async () => {
  topics.push(
    topic("Matrices", { parent_id: "Vectors" }),
    topic("Ranks", { parent_id: "Vectors" }),
  );
  topics[2] = topic("Vectors", { parent_id: "Maths", status: null });
  open({ group: "Maths" });
  const inside = await screen.findByRole("link", { name: "Subtopics of Vectors" });
  expect(inside.getAttribute("href")).toBe("/roadmaps/r/graph?group=Vectors");
  // Tab reaches the card first, and then the link on it.
  const vectors = await cardButton(/^Vectors/);
  expect(vectors.compareDocumentPosition(inside)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
  expect(screen.queryByRole("link", { name: "Subtopics of Limits" })).toBeNull();
  cleanup();

  open({ topic: "Ranks" });
  await graph();
  const levels = within(screen.getByRole("navigation", { name: "Levels" }));
  const linkTo = (name: string) =>
    levels.getByRole("link", { name }).getAttribute("href");
  expect(linkTo("Machine learning")).toBe("/roadmaps/r/graph");
  expect(linkTo("Maths")).toBe("/roadmaps/r/graph?group=Maths");
  // This is the level on the screen.
  expect(levels.queryByRole("link", { name: "Vectors" })).toBeNull();
  expect(levels.getByText("Vectors").getAttribute("aria-current")).toBe("page");
});

test("says why a whole group is blocked", async () => {
  topics[3] = topic("Models", { status: null, available: false });
  topics.push(topic("Scoring", { parent_id: "Models", available: false }));
  unmet = [
    { id: "Maths", title: "Maths", status: null },
    { id: "Limits", title: "Limits", status: null },
  ];
  open({ group: "Models" });
  expect(
    await screen.findByText(
      "This group is blocked until Maths and Limits are finished",
    ),
  ).toBeDefined();
});

test("says nothing about blocking in a group that is available", async () => {
  open({ group: "Maths" });
  await graph();
  expect(screen.queryByText(/This group is blocked/)).toBeNull();
  expect(requests.some((url) => url.endsWith("/availability"))).toBe(false);
});
