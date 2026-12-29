import { act, cleanup, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GOOGLE_SIGN_IN_URL } from "@/lib/api/session";
import { readRoadmapList } from "@/lib/roadmap-list";
import { EXAMPLE_LIST } from "./example-list";
import { LandingPage } from "./landing-page";

let answer: () => Promise<Response>;
const signedIn = async () => new Response('{"id":"1"}');
const signedOut = async () =>
  new Response('{"code":"UNAUTHORIZED"}', { status: 401 });
const offline = () => Promise.reject(new TypeError("Failed to fetch"));

beforeEach(() => {
  answer = signedOut;
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      init.signal?.throwIfAborted();
      return answer();
    }),
  );
  // jsdom has no Web Locks. request.test.ts covers how they are used.
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: {
      request: (_name: string, _options: object, task: () => unknown) => task(),
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function open(address: string) {
  window.history.replaceState(null, "", address);
  // Strict mode runs effects twice, as `next dev` does.
  render(
    <StrictMode>
      <LandingPage />
    </StrictMode>,
  );
}

/** Every link except the ones at the bottom of the page. */
const buttons = () =>
  screen.getAllByRole("link").filter((link) => !link.closest("footer"));

/** Lets the page hear every answer. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve)));

test.each([
  ["a visitor", signedOut],
  ["anyone while the server can't be reached", offline],
])("every button starts Google sign-in for %s", async (_who, reply) => {
  answer = reply;
  open("/");
  await settle();
  expect(fetch).toHaveBeenCalled();
  const links = buttons();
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
  async (reason) => {
    open(`/?auth_error=${reason}`);
    await settle();
    expect(screen.getByRole("alert").textContent).toContain("didn’t finish");
    // Gone after a reload.
    expect(window.location.search).toBe("");
  },
);

test("every button opens the roadmaps of someone already signed in", async () => {
  answer = signedIn;
  open("/?auth_error=failed");
  await screen.findAllByText("Open my roadmaps");
  const links = buttons();
  expect(links.map((link) => link.textContent)).toEqual([
    "Open my roadmaps",
    "Open my roadmaps",
    "Open my roadmaps",
  ]);
  for (const link of links)
    expect(link.getAttribute("href")).toBe("/roadmaps");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(window.location.search).toBe("");
});

test("anyone can open the privacy page from the bottom", () => {
  open("/");
  const link = screen.getByRole("link", { name: "Privacy" });
  expect(link.getAttribute("href")).toBe("/privacy");
});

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
