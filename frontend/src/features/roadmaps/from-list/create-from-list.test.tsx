import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DataProvider } from "@/lib/api/data-provider";
import { FakeAccount } from "@/lib/fake-account";
import { forgetList } from "@/lib/kept-list";
import { CreateFromList } from "./create-from-list";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

/** How the backend answers, and what it was sent. */
let answer: () => Response | Promise<Response>;
let sent: { path: string; body: unknown }[];

const created = () => Response.json({ id: "new" }, { status: 201 });
const loseConnection = () => Promise.reject(new TypeError("Failed to fetch"));

beforeEach(() => {
  sent = [];
  push.mockReset();
  forgetList();
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    sent.push({
      path: new URL(url).pathname,
      body: JSON.parse(String(options.body)),
    });
    return answer();
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const open = () =>
  render(
    <FakeAccount>
      <DataProvider>
        <CreateFromList />
      </DataProvider>
    </FakeAccount>,
  );
const box = () =>
  screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "1. Write or paste your list",
  });
const write = (...lines: string[]) =>
  fireEvent.change(box(), { target: { value: lines.join("\n") } });

test("explains the format until there is something to show", async () => {
  open();
  expect(screen.getByText("Your topics show here as you write.")).toBeDefined();
  expect(screen.getByText("(needs: Name)")).toBeDefined();

  write("# Go", "- Basics");
  await screen.findByRole("heading", { name: "Go" });
  expect(screen.queryByText("(needs: Name)")).toBeNull();
  // The guide can still be opened beside the text.
  fireEvent.click(screen.getByRole("button", { name: "How to write a list" }));
  expect(screen.getByText("(needs: Name)")).toBeDefined();
});

test("shows the topics a list makes", async () => {
  open();
  write(
    "# Machine learning",
    "Build a first model.",
    "- Mathematics: The basics",
    "  - Probability",
    "  - Statistics (needs: Probability)",
  );
  await screen.findByRole("heading", { name: "Machine learning" });
  expect(screen.getByText("Build a first model.")).toBeDefined();
  expect(screen.getAllByText("3 topics, 1 prerequisite")).toHaveLength(2);
  const [mathematics, probability, statistics] =
    screen.getAllByRole("listitem");
  expect(mathematics.contains(probability)).toBe(true);
  expect(statistics.textContent).toBe("StatisticsNeeds Probability");
});

test("problems replace the topics and lead to their line", async () => {
  const writeText = vi
    .fn<(text: string) => Promise<void>>()
    .mockResolvedValue();
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  open();
  write("# Go", "- Basics", "- Types (needs: Basic)", "- Tests");
  await screen.findByRole("heading", { name: "1 problem to fix" });
  expect(screen.queryByRole("button", { name: "Create roadmap" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Go to line 3" }));
  expect(document.activeElement).toBe(box());
  const { value, selectionStart, selectionEnd } = box();
  expect(value.slice(selectionStart, selectionEnd)).toBe(
    "- Types (needs: Basic)",
  );

  fireEvent.click(screen.getByRole("button", { name: "Copy problems" }));
  await screen.findByText("Copied. Paste it into your AI chat.");
  expect(writeText.mock.lastCall?.[0]).toContain(
    '- Line 3, "- Types (needs: Basic)": Types needs “Basic”. No topic',
  );

  write("# Go", "- Basics", "- Types (needs: Basics)", "- Tests");
  await screen.findByRole("button", { name: "Create roadmap" });
});

test("says so when the browser refuses to copy", async () => {
  vi.stubGlobal("navigator", {
    clipboard: { writeText: () => Promise.reject(new Error("refused")) },
  });
  open();
  write("- Basics");
  fireEvent.click(await screen.findByRole("button", { name: "Copy problems" }));
  await screen.findByText(/didn’t allow copying/);
});

const press = async (name: string) =>
  fireEvent.click(await screen.findByRole("button", { name }));

test("creates the roadmap once, and opens it", async () => {
  answer = created;
  open();
  write("# Go", "- Basics", "- Types (needs: Basics)");
  const button = await screen.findByRole("button", { name: "Create roadmap" });
  fireEvent.click(button);
  fireEvent.click(button);
  await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/roadmaps/new"));
  expect(sent).toEqual([
    {
      path: "/roadmaps/import",
      body: {
        roadmap: { title: "Go", description: null },
        topics: [
          { ref: 1, parent_ref: null, title: "Basics", description: null },
          { ref: 2, parent_ref: null, title: "Types", description: null },
        ],
        dependencies: [{ prerequisite_ref: 1, dependent_ref: 2 }],
      },
    },
  ]);
  // Stays busy until the new page opens.
  expect(
    screen.getByRole<HTMLButtonElement>("button", { name: "Creating…" })
      .disabled,
  ).toBe(true);
  expect(box().matches(":disabled")).toBe(true);
});

test("creates what is written, not an older version", async () => {
  answer = created;
  open();
  write("# Go", "- Basics");
  const button = await screen.findByRole("button", { name: "Create roadmap" });
  // Pressed before the topics on screen have caught up.
  write("# Go", "- Basics", "-");
  fireEvent.click(button);
  await screen.findByRole("heading", { name: "1 problem to fix" });
  expect(sent).toHaveLength(0);

  write("# Go", "- Basics");
  await screen.findByRole("button", { name: "Create roadmap" });
  write("# Go", "- Basics", "- Types");
  await press("Create roadmap");
  await vi.waitFor(() => expect(push).toHaveBeenCalled());
  expect(sent).toMatchObject([
    { body: { topics: [{ title: "Basics" }, { title: "Types" }] } },
  ]);
});

test("a lost connection asks to check first, and brings the list back", async () => {
  answer = loseConnection;
  open();
  write("# Go", "- Basics");
  await press("Create roadmap");
  await screen.findByText("We couldn’t confirm your roadmap was created");
  expect(sent).toHaveLength(1);
  expect(box().matches(":disabled")).toBe(false);
  expect(
    screen.getByRole("link", { name: "Check my roadmaps" }).getAttribute("href"),
  ).toBe("/roadmaps");
  write("# Go", "- Basics", "- Types");

  cleanup();
  open();
  expect(box().value).toBe("# Go\n- Basics\n- Types");

  // Once it is created, the page starts empty again.
  answer = created;
  await press("Create roadmap");
  await vi.waitFor(() => expect(push).toHaveBeenCalled());
  cleanup();
  open();
  expect(box().value).toBe("");
});

test("leaving while it is being created does not pull the user back", async () => {
  let finish: (response: Response) => void = () => {};
  answer = () => new Promise((resolve) => (finish = resolve));
  open();
  write("# Go", "- Basics");
  await press("Create roadmap");
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  cleanup();
  finish(created());
  await vi.waitFor(() => {
    cleanup();
    open();
    expect(box().value).toBe("");
  });
  expect(push).not.toHaveBeenCalled();
});

test("a clear refusal can be tried again", async () => {
  answer = () => Response.json({ code: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  open();
  write("# Go", "- Basics");
  await press("Create roadmap");
  await screen.findByText("We couldn’t create your roadmap");
  expect(screen.queryByRole("link", { name: "Check my roadmaps" })).toBeNull();
  answer = created;
  await press("Create roadmap");
  await vi.waitFor(() => expect(push).toHaveBeenCalled());
});
