import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConfirmationProvider } from "@/components/confirmation";
import { DataProvider } from "@/lib/api/data-provider";
import type { Dependency, LearningStatus, Topic } from "@/lib/api/topics";
import { AskAi } from "./ask-ai";
import { OpenBranchesProvider } from "./open-branches";
import { TopicActionsProvider } from "./topic-actions";
import { chatAddress, topicQuestion } from "./topic-question";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const time = "2020-01-05T00:00:00Z";
const topic = (
  id: string,
  parent_id: string | null,
  status: LearningStatus | null,
  description: string | null = null,
): Topic => ({
  id,
  roadmap_id: "r",
  parent_id,
  title: id,
  description,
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

const regression = topic("Regression", "ML", "not_started", "Fit a line.");
const topics = [
  topic("Maths", null, null),
  topic("Algebra", "Maths", "completed"),
  topic("Statistics", "Maths", "skipped"),
  topic("Tools", null, null),
  topic("Python", "Tools", "completed"),
  topic("Git", "Tools", "already_known"),
  topic("ML", null, null),
  regression,
  topic("Evaluation", "ML", "in_progress"),
];
const context = {
  roadmapTitle: "Machine learning",
  topic: regression,
  topics,
  dependencies: [link("Regression", "Evaluation")],
};

test("the question says what the topic is, what is learned and what comes next", () => {
  const [about] = topicQuestion(context).split("\n\n");
  // Everything in Tools is learned, so the group is named once.
  expect(about).toBe(
    [
      "I’m learning “Machine learning”. Teach me “Regression”, from the group “ML”.",
      "What it covers: Fit a line.",
      "I’ve already learned: Algebra, Tools",
      "I’ll need it next for: Evaluation",
    ].join("\n"),
  );
});

test("the question leaves out what a topic does not have", () => {
  const alone = topic("Botany", null, "completed");
  const [about] = topicQuestion({
    roadmapTitle: "Plants",
    topic: alone,
    topics: [alone],
    dependencies: [],
  }).split("\n\n");
  expect(about).toBe("I’m learning “Plants”. Teach me “Botany”.");
});

test("the group of the topic itself is not called learned", () => {
  const done = topics.map((item) =>
    item.parent_id === "ML" ? { ...item, status: "completed" as const } : item,
  );
  expect(topicQuestion({ ...context, topics: done })).toContain(
    "learned: Algebra, Tools, Evaluation\n",
  );
});

test("a long question still fits in an address", () => {
  const asked = topic("ก".repeat(100), null, "not_started", "🌱ก".repeat(2_000));
  const many = Array.from({ length: 60 }, (_, index) =>
    topic(`${"ข".repeat(60)}${index}`, null, "completed"),
  );
  const long = { ...context, topic: asked, topics: [asked, ...many] };
  expect(topicQuestion(long)).toContain(" and 40 more");

  const address = chatAddress("https://chatgpt.com/", long);
  expect(address.length).toBeLessThanOrEqual(7_000);
  expect(new URL(address).searchParams.get("q")).toContain("Teach me “ก");
});

const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
  writeText.mockReset().mockResolvedValue();
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/topics")) return Response.json(topics);
    if (url.endsWith("/dependencies")) {
      return Response.json(context.dependencies);
    }
    return Response.json({ id: "r", title: "Machine learning" });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function openMenu() {
  render(
    <DataProvider>
      <ConfirmationProvider>
        <OpenBranchesProvider roadmapId="r" selectedId="Regression">
          <TopicActionsProvider
            roadmapId="r"
            selectedId="Regression"
            onCheckTopics={() => {}}
          >
            <AskAi topic={regression} topics={topics} />
          </TopicActionsProvider>
        </OpenBranchesProvider>
      </ConfirmationProvider>
    </DataProvider>,
  );
  const button = await screen.findByRole("button", { name: "Ask AI" });
  fireEvent.keyDown(button, { key: "Enter" });
}

test("the chats open in a new tab with the question", async () => {
  await openMenu();
  const chats = [
    ["Open in ChatGPT", "https://chatgpt.com/"],
    ["Open in Claude", "https://claude.ai/new"],
  ];
  for (const [name, start] of chats) {
    const chat = screen.getByRole("menuitem", { name });
    const address = new URL(chat.getAttribute("href") ?? "");
    expect(address.origin + address.pathname).toBe(start);
    expect(address.searchParams.get("q")).toContain("Teach me “Regression”");
    expect(chat.getAttribute("target")).toBe("_blank");
  }
});

test("copying says so and closes the menu", async () => {
  await openMenu();
  fireEvent.click(screen.getByRole("menuitem", { name: "Copy question" }));
  expect(await screen.findByText(/Question copied/)).toBeTruthy();
  expect(writeText).toHaveBeenCalledWith(topicQuestion(context));
  expect(screen.queryByRole("menu")).toBeNull();
});

test("a refused copy is explained, and the chats can still be opened", async () => {
  writeText.mockRejectedValue(new Error("NotAllowedError"));
  await openMenu();
  fireEvent.click(screen.getByRole("menuitem", { name: "Copy question" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "didn’t allow copying",
  );
  expect(screen.getByRole("menuitem", { name: "Open in ChatGPT" })).toBeTruthy();
});
