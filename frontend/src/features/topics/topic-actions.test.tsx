import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConfirmationProvider } from "@/components/confirmation";
import { DataProvider } from "@/lib/api/data-provider";
import type { Dependency, LearningStatus, Topic } from "@/lib/api/topics";
import { FakeAccount } from "@/lib/fake-account";
import { ExplorerFrame } from "./explorer-frame";
import { OpenBranchesProvider } from "./open-branches";
import { TopicPage } from "./topic-page";

let goTo: (topicId: string | undefined) => void;
const replace = vi.fn<(path: string) => void>(() => goTo(undefined));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

const time = "2020-01-05T00:00:00Z";
const roadmap = {
  id: "r",
  title: "Machine learning",
  description: null,
  progress: 0,
  created_at: time,
  updated_at: time,
};

function topic(
  id: string,
  parent_id: string | null,
  status: LearningStatus | null = "not_started",
): Topic {
  return {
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
  };
}

type Change = { method: string; path: string; body: unknown };

/** What the backend has stored, and how it answers the next change. */
let topics: Topic[];
let links: Dependency[];
let changes: Change[];
let answerChange: (change: Change) => Response | Promise<Response>;

const loseConnection = () => Promise.reject(new TypeError("Failed to fetch"));
const refuse = (status: number, code: string) =>
  Response.json({ code, message: "" }, { status });
const done = () => new Response(null, { status: 204 });

beforeEach(() => {
  topics = [
    topic("Maths", null, null),
    topic("Limits", "Maths"),
    topic("Sets", "Maths", "skipped"),
    topic("Models", null, null),
    topic("Trees", "Models", "completed"),
  ];
  links = [];
  changes = [];
  answerChange = done;
  replace.mockClear();
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    const path = new URL(url).pathname;
    if (options.method === "GET") {
      if (path === "/roadmaps") return Response.json([roadmap]);
      if (path.endsWith("/topics")) return Response.json(topics);
      if (path.endsWith("/note")) {
        return Response.json({ code: "NOT_FOUND", message: "" }, { status: 404 });
      }
      if (path.endsWith("/resources")) return Response.json([]);
      if (path.endsWith("/dependencies")) return Response.json(links);
      return Response.json(roadmap);
    }
    const body = options.body ? JSON.parse(String(options.body)) : undefined;
    const change = { method: options.method ?? "", path, body };
    changes.push(change);
    return answerChange(change);
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function App({ first }: { first?: string }) {
  const [topicId, setTopicId] = useState(first);
  useEffect(() => {
    goTo = setTopicId;
  }, []);
  return (
    <FakeAccount>
      <DataProvider>
        <ConfirmationProvider>
          <OpenBranchesProvider roadmapId="r" selectedId={topicId}>
            <ExplorerFrame roadmapId="r" selectedId={topicId} topBar={null}>
              {topicId ? (
                <TopicPage roadmapId="r" topicId={topicId} />
              ) : (
                <h1>Overview page</h1>
              )}
            </ExplorerFrame>
          </OpenBranchesProvider>
        </ConfirmationProvider>
      </DataProvider>
    </FakeAccount>
  );
}

async function open(topicId?: string) {
  render(<App first={topicId} />);
  await screen.findByRole("heading", { name: topicId ?? "Overview page" });
}

/** In the explorer, because the page can list the same topic. */
const row = (name: string) =>
  within(screen.getByRole("complementary", { hidden: true })).queryByRole("link", {
    name: new RegExp(`^${name}`),
  });
const dialog = () => within(screen.getByRole("dialog"));
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
const type = (name: RegExp, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });
const dialogClosed = () =>
  vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

async function openMenu(topicId: string) {
  fireEvent.keyDown(
    screen.getByRole("button", { name: `Actions for ${topicId}` }),
    { key: "Enter" },
  );
  await screen.findByRole("menu");
}
async function choose(topicId: string, action: string) {
  await openMenu(topicId);
  fireEvent.click(screen.getByRole("menuitem", { name: action }));
  await screen.findByRole("dialog");
}
const place = (name: RegExp) =>
  dialog().getByRole<HTMLInputElement>("radio", { name });

test("adds a topic without leaving the page", async () => {
  answerChange = () => {
    topics.push(topic("Neural nets", null));
    return Response.json(topics.at(-1), { status: 201 });
  };
  await open("Trees");
  press("Add topic");
  dialog().getByText("At the top level of Machine learning");
  type(/^Title/, " Neural nets ");
  fireEvent.click(dialog().getByRole("button", { name: "Add topic" }));
  await dialogClosed();
  // The explorer is already up to date when the dialog closes.
  expect(row("Neural nets")).not.toBeNull();
  screen.getByText("Neural nets added");
  screen.getByRole("heading", { name: "Trees" });
  expect(changes).toEqual([
    {
      method: "POST",
      path: "/roadmaps/r/topics",
      body: { title: "Neural nets", description: null, parent_id: null },
    },
  ]);
});

test("adding the first subtopic warns and opens the branch", async () => {
  topics = [topic("Sets", null, "skipped")];
  answerChange = () => {
    topics = [topic("Sets", null, null), topic("Unions", "Sets")];
    return Response.json(topics[1], { status: 201 });
  };
  await open("Sets");
  await choose("Sets", "Add subtopic");
  dialog().getByText("Sets will become a parent topic");
  dialog().getByText(/^Its Skipped status will be removed/);
  type(/^Title/, "Unions");
  press("Add subtopic");
  await dialogClosed();
  expect(row("Unions")).not.toBeNull();
});

test("keeps the text while the user checks if a topic was added", async () => {
  answerChange = loseConnection;
  await open();
  press("Add topic");
  type(/^Title/, "Neural nets");
  fireEvent.click(dialog().getByRole("button", { name: "Add topic" }));
  await screen.findByText("We couldn’t confirm your topic was added");
  // It was added after all, so checking has to load the topics again.
  topics = [...topics, topic("Saved anyway", null, "not_started")];
  press("Check my topics");
  await dialogClosed();
  await screen.findByRole("link", { name: /^Saved anyway/ });
  press("Add topic");
  expect(
    screen.getByRole<HTMLInputElement>("textbox", { name: /^Title/ }).value,
  ).toBe("Neural nets");
  expect(changes).toHaveLength(1);
});

test("an edit sends only what changed", async () => {
  answerChange = () => {
    topics = topics.map((item) =>
      item.id === "Trees" ? { ...item, title: "Forests" } : item,
    );
    return Response.json(topics.at(-1));
  };
  await open("Trees");
  await choose("Trees", "Edit topic");
  type(/^Title/, "Forests");
  press("Save changes");
  await dialogClosed();
  screen.getByRole("heading", { name: "Forests" });
  expect(changes).toEqual([
    { method: "PATCH", path: "/topics/Trees", body: { title: "Forests" } },
  ]);
});

test("deleting names what is lost and opens the overview", async () => {
  answerChange = () => {
    topics = topics.slice(3);
    return done();
  };
  await open("Maths");
  await choose("Maths", "Delete topic");
  dialog().getByText(/its 2 subtopics, and all their notes/);
  press("Delete topic");
  await dialogClosed();
  expect(replace).toHaveBeenCalledWith("/roadmaps/r");
  screen.getByRole("heading", { name: "Overview page" });
  screen.getByText("Maths deleted");
  expect(row("Maths")).toBeNull();
  expect(screen.queryByText("This topic isn’t available")).toBeNull();
});

test("deleting warns about a parent left empty, and can be tried again", async () => {
  answerChange = loseConnection;
  await open("Trees");
  await choose("Trees", "Delete topic");
  dialog().getByText(/^Models has no other subtopics/);
  press("Delete topic");
  await screen.findByText("We couldn’t confirm this topic was deleted");
  // The first try did work, so the topic is already gone.
  answerChange = () => refuse(404, "NOT_FOUND");
  press("Try again");
  await dialogClosed();
  screen.getByText("Trees deleted");
});

test("cancelling an unconfirmed delete says when the topic is gone", async () => {
  answerChange = () => {
    topics = topics.slice(0, 4);
    return loseConnection();
  };
  await open("Trees");
  await choose("Trees", "Delete topic");
  press("Delete topic");
  await screen.findByText("We couldn’t confirm this topic was deleted");
  await vi.waitFor(() => expect(row("Trees")).toBeNull());
  press("Cancel");
  await screen.findByText("This topic isn’t available");
});

test("moves with the dialog, and says what else changes", async () => {
  answerChange = () => {
    topics = [
      topic("Maths", null, null),
      topic("Limits", "Maths"),
      topic("Sets", "Maths", null),
      topic("Trees", "Sets", "completed"),
      topic("Models", null),
    ];
    return Response.json(topics[3]);
  };
  await open("Trees");
  await choose("Trees", "Move to…");
  await dialog().findByRole("radio", { name: "Top level" });
  expect(place(/^Models/).disabled).toBe(true);
  expect(dialog().queryByRole("radio", { name: /^Trees/ })).toBeNull();
  fireEvent.click(place(/^Sets/));
  dialog().getByText("Two other topics will change");
  press("Move to Sets");
  await dialogClosed();
  screen.getByText("Trees moved into Sets");
  // Its new branch is open, so the topic stays visible.
  expect(row("Trees")).not.toBeNull();
  expect(changes).toEqual([
    { method: "POST", path: "/topics/Trees/move", body: { parent_id: "Sets" } },
  ]);
});

test("a move refused because of another tab asks to choose again", async () => {
  answerChange = () => {
    topics = topics.filter(({ id }) => id !== "Sets");
    return refuse(404, "NOT_FOUND");
  };
  await open("Trees");
  await choose("Trees", "Move to…");
  fireEvent.click(await dialog().findByRole("radio", { name: "Sets" }));
  press("Move to Sets");
  await screen.findByText("Trees wasn’t moved");
  expect(dialog().queryByRole("radio", { name: "Sets" })).toBeNull();
  const move = dialog().getByRole<HTMLButtonElement>("button", {
    name: "Move topic",
  });
  expect(move.disabled).toBe(true);
});

test("a move that lost its connection keeps the choice, even if it worked", async () => {
  answerChange = () => {
    topics = topics.map((item) =>
      item.id === "Limits" ? { ...item, parent_id: "Models" } : item,
    );
    return loseConnection();
  };
  await open("Limits");
  await choose("Limits", "Move to…");
  fireEvent.click(await dialog().findByRole("radio", { name: "Models" }));
  press("Move to Models");
  await screen.findByText("We couldn’t confirm Limits was moved");
  await vi.waitFor(() => expect(place(/^Models/).disabled).toBe(true));
  expect(place(/^Models/).checked).toBe(true);
  answerChange = () => Response.json(topics[1]);
  press("Try again");
  await dialogClosed();
  screen.getByText("Limits moved into Models");
});

test("removes prerequisite links before moving", async () => {
  links = [
    { prerequisite_id: "Limits", dependent_id: "Sets", created_at: time },
  ];
  answerChange = () => {
    links = [];
    return done();
  };
  await open("Limits");
  await choose("Limits", "Move to…");
  await screen.findByRole("heading", { name: "Limits can’t move yet" });
  dialog().getByText("Needs Limits");
  press(/link with Sets$/);
  await screen.findByRole("heading", { name: "Limits can move now" });
  expect(changes).toEqual([
    {
      method: "DELETE",
      path: "/roadmaps/r/dependencies/Limits/Sets",
      body: undefined,
    },
  ]);
  press("Choose where to move");
  await dialog().findByRole("radio", { name: "Top level" });
});

test("the menu says why something is not possible", async () => {
  topics = [topic("Sets", null, null), topic("A", "Sets", null), topic("B", "A")];
  await open("Sets");
  await openMenu("Sets");
  const move = screen.getByRole("menuitem", { name: /nowhere else to move it/ });
  expect(move.getAttribute("aria-disabled")).toBe("true");
  cleanup();
  await open("B");
  await openMenu("B");
  screen.getByRole("menuitem", { name: /three levels deep/ });
});

test("closes the dialog when another page opens", async () => {
  await open("Trees");
  await choose("Trees", "Edit topic");
  act(() => goTo("Limits"));
  await dialogClosed();
});

/** jsdom has no drag data of its own. */
function dragEvent(name: "dragStart" | "dragOver" | "drop", target: Element) {
  const event = createEvent[name](target);
  Object.assign(event, {
    dataTransfer: { clearData() {}, setData() {}, setDragImage() {} },
  });
  fireEvent(target, event);
  return event;
}
async function drag(name: string) {
  // The drag starts in a timer. `act` also waits until the page listens for drops.
  await act(async () => {
    dragEvent("dragStart", row(name)!);
    await new Promise((resolve) => setTimeout(resolve));
  });
  screen.getByText("Drop it on another topic");
}

test("dragging moves at once when no other status changes", async () => {
  answerChange = () => {
    topics = topics.map((item) =>
      item.id === "Limits" ? { ...item, parent_id: null } : item,
    );
    return Response.json(topics[1]);
  };
  await open("Limits");
  await drag("Limits");
  const top = row("Top level")!;
  expect(dragEvent("dragOver", top).defaultPrevented).toBe(true);
  screen.getByText("Move to the top level");
  dragEvent("drop", top);
  await screen.findByText("Limits moved to the top level");
  expect(changes[0]?.body).toEqual({ parent_id: null });
  expect(row("Overview")).not.toBeNull();
});

test("dragging asks first when another status changes", async () => {
  await open("Limits");
  await drag("Limits");
  dragEvent("dragOver", row("Sets")!);
  dragEvent("drop", row("Sets")!);
  await screen.findByRole("heading", { name: "Move Limits into Sets?" });
  expect(changes).toEqual([]);
  answerChange = loseConnection;
  press("Move topic");
  await screen.findByText("We couldn’t confirm Limits was moved");
  press("Try again");
  await vi.waitFor(() => expect(changes).toHaveLength(2));
});

test("a drag that fails late waits for the open dialog", async () => {
  let fail = () => {};
  answerChange = () =>
    new Promise((_, reject) => {
      fail = () => reject(new TypeError("Failed to fetch"));
    });
  await open("Limits");
  await drag("Limits");
  dragEvent("drop", row("Top level")!);
  await vi.waitFor(() => expect(changes).toHaveLength(1));
  press("Add topic");
  type(/^Title/, "Neural nets");
  await act(async () => fail());
  expect(
    screen.getByRole<HTMLInputElement>("textbox", { name: /^Title/ }).value,
  ).toBe("Neural nets");
  press("Cancel");
  await screen.findByText("We couldn’t confirm Limits was moved");
});

test("a drag ends when the pointer moves again", async () => {
  await open("Limits");
  await drag("Limits");
  fireEvent.pointerMove(document.body);
  await vi.waitFor(() => expect(row("Top level")).toBeNull());
});

test("dragging refuses a topic with links and its current parent", async () => {
  links = [
    { prerequisite_id: "Limits", dependent_id: "Sets", created_at: time },
  ];
  await open("Limits");
  await openTrees();
  dragEvent("dragStart", row("Limits")!);
  await screen.findByText("Remove its prerequisite links first");
  expect(dragEvent("dragOver", row("Models")!).defaultPrevented).toBe(false);
  dragEvent("drop", row("Models")!);
  await drag("Trees");
  expect(dragEvent("dragOver", row("Models")!).defaultPrevented).toBe(false);
  screen.getByText("Already here");
  dragEvent("drop", row("Models")!);
  expect(changes).toEqual([]);
});
async function openTrees() {
  press("Subtopics of Models");
  await vi.waitFor(() => expect(row("Trees")).not.toBeNull());
}

test("a closed branch opens when a topic is held over it", async () => {
  await open("Limits");
  await drag("Limits");
  expect(row("Trees")).toBeNull();
  dragEvent("dragOver", row("Models")!);
  await vi.waitFor(() => expect(row("Trees")).not.toBeNull(), 2_000);
});
