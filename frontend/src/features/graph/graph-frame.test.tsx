import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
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
let failing: string | null;
let canArrange: boolean;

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
  failing = null;
  canArrange = true;
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (url: string) => {
    if (failing && url.endsWith(failing)) {
      return Response.json({ code: "NOT_FOUND", message: "" }, { status: 404 });
    }
    return Response.json(
      url.endsWith("/topics")
        ? topics
        : url.endsWith("/dependencies")
          ? links
          : roadmap,
    );
  });
  // A desktop where the user asked for less motion, so nothing is animated.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduced-motion"),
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

function open(address: { topic?: string; group?: string } = {}) {
  render(
    <DataProvider>
      <GraphFrame
        roadmapId="r"
        address={{ topic: null, group: null, ...address }}
        topBar={null}
        accountMenu={null}
        addTopicButton={<button>Add topic</button>}
      />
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
    expect(screen.getByText("Models · Not started · Blocked")).toBeDefined();
  });
  expect(zoomOut.getAttribute("aria-disabled")).toBe("true");
});
