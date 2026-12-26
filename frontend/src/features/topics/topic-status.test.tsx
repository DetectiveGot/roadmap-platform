import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConfirmationProvider } from "@/components/confirmation";
import { DataProvider } from "@/lib/api/data-provider";
import { type LearningStatus, type Topic, useTopics } from "@/lib/api/topics";
import { OpenBranchesProvider } from "./open-branches";
import { TopicActionsProvider } from "./topic-actions";
import { TopicStatus } from "./topic-status";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const time = "2020-01-05T00:00:00Z";
const topic = (
  id: string,
  parent_id: string | null,
  status: LearningStatus | null,
  progress = 0,
): Topic => ({
  id,
  roadmap_id: "r",
  parent_id,
  title: id,
  description: null,
  status,
  progress,
  available: true,
  created_at: time,
  updated_at: time,
});

let topics: Topic[];
let sent: unknown[];
let answerChange: () => Response | Promise<Response>;

const save = (status: LearningStatus) => {
  topics = topics.map((item) => (item.id === "Limits" ? { ...item, status } : item));
  return Response.json(topics[1]);
};
const loseConnection = () => Promise.reject(new TypeError("Failed to fetch"));

beforeEach(() => {
  topics = [
    topic("Maths", null, null, 33.3),
    topic("Limits", "Maths", "not_started"),
    topic("Sets", "Maths", "skipped"),
    topic("Shapes", "Maths", "already_known"),
  ];
  sent = [];
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    if (options.method === "GET") {
      return Response.json(url.endsWith("/topics") ? topics : []);
    }
    sent.push(JSON.parse(String(options.body)));
    return answerChange();
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function Page({ id }: { id: string }) {
  const { data = [] } = useTopics("r");
  const shown = data.find((item) => item.id === id);
  return shown ? <TopicStatus topic={shown} topics={data} /> : null;
}

function open(id: string) {
  render(
    <DataProvider>
      <ConfirmationProvider>
        <OpenBranchesProvider roadmapId="r" selectedId={id}>
          <TopicActionsProvider
            roadmapId="r"
            selectedId={id}
            onCheckTopics={() => {}}
          >
            <Page id={id} />
          </TopicActionsProvider>
        </OpenBranchesProvider>
      </ConfirmationProvider>
    </DataProvider>,
  );
}

const button = (name: string) => screen.findByRole("button", { name });
async function choose(current: string, next: RegExp) {
  fireEvent.keyDown(await button(`Status: ${current}`), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitemradio", { name: next }));
}

test("saves the chosen status and cannot be opened meanwhile", async () => {
  let finish = () => {};
  answerChange = () =>
    new Promise((resolve) => {
      finish = () => resolve(save("completed"));
    });
  open("Limits");
  await choose("Not started", /^Completed/);
  const saving = await button("Saving…");
  expect(screen.queryByRole("menu")).toBeNull();
  fireEvent.keyDown(saving, { key: "Enter" });
  expect(screen.queryByRole("menu")).toBeNull();
  finish();
  await button("Status: Completed");
  expect(sent).toEqual([{ status: "completed" }]);
});

test("choosing the current status sends nothing", async () => {
  open("Limits");
  await choose("Not started", /^Not started/);
  await button("Status: Not started");
  expect(sent).toEqual([]);
});

test("after a lost connection the same choice can be sent again", async () => {
  answerChange = loseConnection;
  open("Limits");
  await choose("Not started", /^Skipped/);
  await screen.findByText(/^We couldn’t confirm your status change/);
  answerChange = () => save("skipped");
  fireEvent.click(await button("Try again"));
  await button("Status: Skipped");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(sent).toEqual([{ status: "skipped" }, { status: "skipped" }]);
});

test("says nothing if the status was saved before the connection dropped", async () => {
  answerChange = () => {
    save("completed");
    return loseConnection();
  };
  open("Limits");
  await choose("Not started", /^Completed/);
  await button("Status: Completed");
  await vi.waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});

test("a topic with subtopics shows progress instead of a status", async () => {
  open("Maths");
  // Skipped adds no progress, so only Shapes is learned.
  await screen.findByText("1 of 3 learned");
  screen.getByText("33%");
  expect(screen.queryByRole("button", { name: /^Status/ })).toBeNull();
});
