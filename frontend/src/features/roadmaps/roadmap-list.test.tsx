import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConfirmationProvider } from "@/components/confirmation";
import { DataProvider } from "@/lib/api/data-provider";
import type { Roadmap } from "@/lib/api/roadmaps";
import { RoadmapList } from "./roadmap-list";

function roadmap(id: string, changes: Partial<Roadmap> = {}): Roadmap {
  const time = new Date(2020, 0, 5).toISOString();
  return {
    id,
    title: `Roadmap ${id}`,
    description: null,
    progress: 0,
    created_at: time,
    updated_at: time,
    ...changes,
  };
}

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

let answer: () => Response | Promise<Response>;
let requests: number;

beforeEach(() => {
  requests = 0;
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async () => {
    requests++;
    return answer();
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function open() {
  render(
    <DataProvider>
      <ConfirmationProvider>
        <RoadmapList />
      </ConfirmationProvider>
    </DataProvider>,
  );
}

test("shows every roadmap in the backend's order, each with its own link", async () => {
  answer = () =>
    Response.json([
      roadmap("b", { description: "Newest", progress: 31.58 }),
      roadmap("c", { progress: 100 }),
      roadmap("a"),
    ]);
  open();
  await screen.findByRole("heading", { name: "Roadmap b" });
  expect(screen.getByText("Newest")).toBeDefined();
  expect(screen.getByText("32%")).toBeDefined();
  expect(
    screen.getAllByRole("link").map((link) => link.getAttribute("href")),
  ).toEqual([
    "/roadmaps/from-list",
    "/roadmaps/b",
    "/roadmaps/c",
    "/roadmaps/a",
  ]);
});

test("says so when there are no roadmaps", async () => {
  answer = () => Response.json([]);
  open();
  await screen.findByText("Create your first roadmap");
  expect(screen.getByRole("button", { name: "Create roadmap" })).toBeDefined();
  expect(
    screen.getByRole("link", { name: "Create from a list" }).getAttribute("href"),
  ).toBe("/roadmaps/from-list");
});

test("tries a lost connection once more, then lets the user retry", async () => {
  answer = () => Promise.reject(new TypeError("Failed to fetch"));
  open();
  // The second try comes a second after the first.
  await screen.findByText("Your roadmaps didn’t load", {}, { timeout: 4000 });
  expect(requests).toBe(2);

  answer = () => Response.json([roadmap("a")]);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("Roadmap a");
});

test("does not repeat a request the backend refused", async () => {
  answer = () => new Response('{"code":"INTERNAL_ERROR"}', { status: 500 });
  open();
  await screen.findByRole("alert");
  expect(requests).toBe(1);
});

test("keeps the list and says so when loading it again fails", async () => {
  answer = () => Response.json([roadmap("a")]);
  open();
  await screen.findByText("Roadmap a");

  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
  answer = () => new Response('{"code":"INTERNAL_ERROR"}', { status: 500 });
  window.dispatchEvent(new Event("visibilitychange"));
  await screen.findByText("This list may be out of date");
  expect(screen.getByText("Roadmap a")).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();

  answer = () => Response.json([roadmap("a"), roadmap("b")]);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("Roadmap b");
  expect(screen.queryByText("This list may be out of date")).toBeNull();
});

test("loads by itself after coming back online", async () => {
  answer = () => new Response('{"code":"INTERNAL_ERROR"}', { status: 500 });
  open();
  await screen.findByRole("alert");

  answer = () => Response.json([roadmap("a")]);
  window.dispatchEvent(new Event("offline"));
  window.dispatchEvent(new Event("online"));
  await screen.findByText("Roadmap a");
});
