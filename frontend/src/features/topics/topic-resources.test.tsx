import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConfirmationProvider } from "@/components/confirmation";
import { DataProvider } from "@/lib/api/data-provider";
import type { Resource } from "@/lib/api/resources";
import type { Topic } from "@/lib/api/topics";
import { TopicResources } from "./topic-resources";

const time = "2020-01-05T00:00:00Z";
const topic: Topic = {
  id: "t",
  roadmap_id: "r",
  parent_id: null,
  title: "Limits",
  description: null,
  status: "not_started",
  progress: 0,
  available: true,
  created_at: time,
  updated_at: time,
};
const resource = (id: string, title: string, url: string): Resource => ({
  id,
  topic_id: "t",
  title,
  url,
  created_at: time,
  updated_at: time,
});

/** What the fake backend has saved. */
let saved: Resource[];
/** Answers the next request instead of the backend. */
let intercept: (() => Promise<Response>) | null;
let changes: { method: string; body: unknown }[];

beforeEach(() => {
  saved = [resource("1", "Limits guide", "https://example.org/limits")];
  intercept = null;
  changes = [];
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (url: string, options?: RequestInit) => {
    const method = options?.method?.toUpperCase() ?? "GET";
    const body = options?.body ? JSON.parse(String(options.body)) : undefined;
    if (method !== "GET") changes.push({ method, body });
    if (intercept) {
      const answer = intercept;
      intercept = null;
      return answer();
    }
    const id = url.split("/").at(-1);
    if (method === "POST") {
      saved = [...saved, resource("2", body.title, body.url)];
      return Response.json(saved.at(-1), { status: 201 });
    }
    if (method === "PATCH") {
      saved = saved.map((item) => (item.id === id ? { ...item, ...body } : item));
      return Response.json(saved[0]);
    }
    if (method === "DELETE") {
      saved = saved.filter((item) => item.id !== id);
      return new Response(null, { status: 204 });
    }
    return Response.json(saved);
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const open = () =>
  render(
    <DataProvider>
      <ConfirmationProvider>
        <h1 tabIndex={-1}>Limits</h1>
        <TopicResources topic={topic} inTab={false} />
      </ConfirmationProvider>
    </DataProvider>,
  );
const press = async (name: string) =>
  fireEvent.click(await screen.findByRole("button", { name }));
const dialog = async (name: string) =>
  within(await screen.findByRole("dialog", { name }));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = (name: string) => {
  const form = screen.getByRole("dialog");
  fireEvent.click(within(form).getByRole("button", { name }));
};
async function choose(item: string) {
  const menu = await screen.findByRole("button", { name: "Actions for Limits guide" });
  fireEvent.keyDown(menu, { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
}
const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
const lost = () => Promise.reject(new TypeError("Failed to fetch"));

test("opens a resource in a new tab and shows its site", async () => {
  open();
  const link = await screen.findByRole("link", { name: /^Limits guide/ });
  expect(link.getAttribute("href")).toBe("https://example.org/limits");
  expect(link.getAttribute("target")).toBe("_blank");
  screen.getByText("example.org");
});

test("adds a resource without the spaces around its text", async () => {
  saved = [];
  open();
  await screen.findByText("No resources yet");
  await press("Add resource");
  await dialog("Add resource");
  type("Title", " Video ");
  type("Web address", " https://example.org/v ");
  submit("Add resource");
  await closed();
  expect(changes).toEqual([
    { method: "POST", body: { title: "Video", url: "https://example.org/v" } },
  ]);
  screen.getByRole("link", { name: /^Video/ });
});

test("explains missing text, and offers to complete an address", async () => {
  open();
  await press("Add resource");
  const form = await dialog("Add resource");
  submit("Add resource");
  form.getByText("Enter a title");
  form.getByText("Enter a web address");
  expect(document.activeElement).toBe(screen.getByLabelText("Title"));
  type("Title", "Video");
  type("Web address", "example.org/v");
  submit("Add resource");
  form.getByText("Start the address with https://");
  await press("Use https://example.org/v");
  expect(form.queryByRole("alert")).toBeNull();
  expect(changes).toEqual([]);
  submit("Add resource");
  await closed();
  expect(saved.at(-1)?.url).toBe("https://example.org/v");
});

test("keeps the text while checking an unconfirmed resource", async () => {
  open();
  await press("Add resource");
  const form = await dialog("Add resource");
  type("Title", "Video");
  type("Web address", "https://example.org/v");
  intercept = lost;
  submit("Add resource");
  await form.findByText("We couldn’t confirm your resource was added");
  await press("Check my resources");
  await press("Add resource");
  expect(screen.getByLabelText<HTMLInputElement>("Title").value).toBe("Video");
  // Leaving without a problem clears it.
  submit("Cancel");
  await press("Add resource");
  expect(screen.getByLabelText<HTMLInputElement>("Title").value).toBe("");
});

test("sends only what changed, also after a try that may have been saved", async () => {
  open();
  await choose("Edit resource");
  const form = await dialog("Edit resource");
  type("Title", "Guide");
  intercept = lost;
  submit("Save changes");
  await form.findByText("We couldn’t confirm your changes were saved");
  type("Title", "Limits guide");
  submit("Save again");
  await closed();
  expect(changes.map(({ body }) => body)).toEqual([
    { title: "Guide" },
    { title: "Limits guide" },
  ]);
});

test("an older http resource can be renamed, but not given another http address", async () => {
  saved = [resource("1", "Limits guide", "http://example.org/limits")];
  open();
  await choose("Edit resource");
  const form = await dialog("Edit resource");
  type("Web address", "http://example.org/new");
  submit("Save changes");
  form.getByText("Start the address with https://");
  form.getByRole("button", { name: "Use https://example.org/new" });
  type("Web address", "http://example.org/limits");
  type("Title", "Guide");
  submit("Save changes");
  await closed();
  expect(changes).toEqual([{ method: "PATCH", body: { title: "Guide" } }]);
});

test("saves nothing when nothing changed", async () => {
  open();
  await choose("Edit resource");
  await dialog("Edit resource");
  submit("Save changes");
  await closed();
  expect(changes).toEqual([]);
});

test("asks before deleting, then says it is gone", async () => {
  open();
  await choose("Delete resource");
  const form = await dialog("Delete Limits guide?");
  form.getByText(/^This removes the link from Limits/);
  submit("Delete resource");
  await screen.findByText("No resources yet");
  await screen.findByText("Limits guide deleted");
  await closed();
  expect(document.activeElement?.textContent).toBe("Limits");
});

test("can be tried again by itself, and adding still works meanwhile", async () => {
  intercept = async () =>
    Response.json({ code: "INTERNAL_ERROR", message: "" }, { status: 400 });
  open();
  await screen.findByText("Resources didn’t load.");
  screen.getByRole("button", { name: "Add resource" });
  await press("Try again");
  await screen.findByRole("link", { name: /^Limits guide/ });
});
