import { cleanup, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, expect, test } from "vitest";
import { GOOGLE_SIGN_IN_URL } from "@/lib/api/session";
import { readRoadmapList } from "@/lib/roadmap-list";
import { EXAMPLE_LIST } from "./example-list";
import { LandingPage } from "./landing-page";

afterEach(cleanup);

function open(address: string) {
  window.history.replaceState(null, "", address);
  // Strict mode runs effects twice, as `next dev` does.
  render(
    <StrictMode>
      <LandingPage />
    </StrictMode>,
  );
}

test("every button starts Google sign-in", () => {
  open("/");
  const links = screen.getAllByRole("link");
  expect(links.map((link) => link.textContent)).toEqual([
    "Sign in",
    "Continue with Google",
    "Continue with Google",
  ]);
  for (const link of links)
    expect(link.getAttribute("href")).toBe(GOOGLE_SIGN_IN_URL);
  expect(screen.queryByRole("alert")).toBeNull();
});

test.each(["cancelled", "failed"])(
  "explains a %s Google sign-in once",
  (reason) => {
    open(`/?auth_error=${reason}`);
    expect(screen.getByRole("alert").textContent).toContain("didn’t finish");
    // Gone after a reload.
    expect(window.location.search).toBe("");
  },
);

test("the example list makes the roadmap in the picture", () => {
  const { title, topics, problems } = readRoadmapList(EXAMPLE_LIST);
  expect(problems).toEqual([]);
  expect(title).toBe("Build a robot");
  const names = new Map(topics.map((topic) => [topic.ref, topic.title]));
  const arrows = topics.flatMap((topic) =>
    topic.needs.map((ref) => `${names.get(ref)} → ${topic.title}`),
  );
  expect(arrows).toEqual([
    "Electronics → Motors",
    "Electronics → Sensors",
    "Programming → Sensors",
    "Motors → Moving around",
    "Sensors → Following a line",
    "Moving around → First robot",
    "Following a line → First robot",
  ]);
});
