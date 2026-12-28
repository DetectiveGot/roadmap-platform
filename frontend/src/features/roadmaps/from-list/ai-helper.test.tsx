import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { readRoadmapList } from "@/lib/roadmap-list";
import { AiHelper, PROMPT } from "./ai-helper";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("the example in the prompt is a list this page can read", () => {
  const example = PROMPT.slice(PROMPT.indexOf("# "), PROMPT.indexOf("Rules:"));
  // AI chats answer with a code block.
  const list = readRoadmapList("```\n" + example.trim() + "\n```");
  expect(list.problems).toEqual([]);
  expect(list.title).toBe("Home baking");
  // It shows all three levels.
  expect(new Set(list.topics.map((topic) => topic.level)).size).toBe(3);
});

test("copies the prompt, and shows it only when asked", async () => {
  const writeText = vi
    .fn<(text: string) => Promise<void>>()
    .mockResolvedValue();
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  render(<AiHelper />);
  fireEvent.click(screen.getByRole("button", { name: "Copy prompt" }));
  await screen.findByText("Copied. Paste it into your AI chat.");
  expect(writeText).toHaveBeenCalledWith(PROMPT);

  expect(screen.queryByText(/I want to learn/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Show prompt" }));
  expect(screen.getByText(/I want to learn/).textContent).toBe(PROMPT);
  fireEvent.click(screen.getByRole("button", { name: "Hide prompt" }));
  expect(screen.queryByText(/I want to learn/)).toBeNull();
});
