import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { CreateFromList } from "./create-from-list";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const box = () =>
  screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "1. Write or paste your list",
  });
const write = (...lines: string[]) =>
  fireEvent.change(box(), { target: { value: lines.join("\n") } });

test("explains the format until there is something to show", async () => {
  render(<CreateFromList />);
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
  render(<CreateFromList />);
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
  render(<CreateFromList />);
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
  render(<CreateFromList />);
  write("- Basics");
  fireEvent.click(await screen.findByRole("button", { name: "Copy problems" }));
  await screen.findByText(/didn’t allow copying/);
});
