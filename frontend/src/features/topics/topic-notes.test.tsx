import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConfirmationProvider } from "@/components/confirmation";
import { DataProvider } from "@/lib/api/data-provider";
import { FakeAccount } from "@/lib/fake-account";
import { TopicNotes } from "./topic-notes";

let answer: () => Response;

const time = "2020-01-05T00:00:00Z";
const note = (content: string) => () =>
  Response.json({ topic_id: "t", content, created_at: time, updated_at: time });
const refuse = (status: number, code: string) => () =>
  Response.json({ code, message: "" }, { status });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async () => answer());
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
        <ConfirmationProvider>
          <TopicNotes topic={{ id: "t", title: "Limits" }} />
        </ConfirmationProvider>
      </DataProvider>
    </FakeAccount>,
  );

test("shows the note", async () => {
  answer = note("# What to remember");
  open();
  expect(
    await screen.findByRole("heading", { name: "What to remember" }, { timeout: 5_000 }),
  ).toBeDefined();
});

test("says so when there is no note, or an empty one", async () => {
  answer = refuse(404, "NOT_FOUND");
  open();
  expect(await screen.findByText("No note yet")).toBeDefined();
  cleanup();
  answer = note(" \n");
  open();
  expect(await screen.findByText("No note yet")).toBeDefined();
});

test("a failed load is not mistaken for no note, and can be tried again", async () => {
  answer = refuse(500, "INTERNAL_ERROR");
  open();
  expect(await screen.findByText("Your note didn’t load.")).toBeDefined();
  expect(screen.queryByText("No note yet")).toBeNull();
  answer = refuse(404, "NOT_FOUND");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("No note yet")).toBeDefined();
});
