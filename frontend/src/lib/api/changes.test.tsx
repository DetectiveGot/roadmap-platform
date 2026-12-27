import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DataProvider } from "./data-provider";
import {
  type Resource,
  useAddResource,
  useDeleteResource,
  useEditResource,
  useResources,
} from "./resources";
import { type Topic, useAddDependency, useChangeStatus, useTopics } from "./topics";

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
const resource: Resource = {
  id: "s",
  topic_id: "t",
  title: "Guide",
  url: "https://example.org",
  created_at: time,
  updated_at: time,
};

/** Every request, such as "GET /topics/t/resources". */
let sent: string[];
let bodies: unknown[];
let answerChange: () => Response | Promise<Response>;

const refuse = (status: number, code: string) => () =>
  Response.json({ code, message: "" }, { status });

beforeEach(() => {
  sent = [];
  bodies = [];
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const method = (init?.method ?? "GET").toUpperCase();
    sent.push(`${method} ${url.pathname}`);
    if (method === "GET") {
      return Response.json(url.pathname.endsWith("/resources") ? [resource] : [topic]);
    }
    if (typeof init?.body === "string") bodies.push(JSON.parse(init.body));
    return answerChange();
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** Opens a page that shows topics and resources, and can make one change. */
async function open<T>(useChange: () => T) {
  const { result } = renderHook(
    () => ({
      topics: useTopics("r"),
      resources: useResources("t"),
      change: useChange(),
    }),
    { wrapper: DataProvider },
  );
  await waitFor(() => {
    expect(result.current.topics.data).toHaveLength(1);
    expect(result.current.resources.data).toHaveLength(1);
  });
  sent = [];
  return result;
}

test("a new status loads the topics again, but not the resources", async () => {
  answerChange = () => Response.json({ ...topic, status: "completed" });
  const page = await open(() => useChangeStatus(topic));
  await act(() => page.current.change.mutateAsync("completed"));
  expect(bodies).toEqual([{ status: "completed" }]);
  expect(sent).toEqual(["PATCH /topics/t/status", "GET /roadmaps/r/topics"]);
});

test("a prerequisite that is already there counts as added", async () => {
  answerChange = refuse(409, "DEPENDENCY_ALREADY_EXISTS");
  const page = await open(() => useAddDependency("r"));
  const link = { prerequisite_id: "a", dependent_id: "t" };
  await act(() => page.current.change.mutateAsync(link));
  expect(bodies).toEqual([link]);
  expect(sent).toContain("GET /roadmaps/r/topics");
});

test("a prerequisite that would make a circle is an error", async () => {
  answerChange = refuse(409, "DEPENDENCY_CYCLE");
  const page = await open(() => useAddDependency("r"));
  await act(async () => {
    await expect(
      page.current.change.mutateAsync({ prerequisite_id: "a", dependent_id: "t" }),
    ).rejects.toMatchObject({ code: "DEPENDENCY_CYCLE" });
  });
  // Another tab may have added the other link, so the topics load again.
  expect(sent).toContain("GET /roadmaps/r/topics");
});

test("a changed resource loads the resources again, but not the topics", async () => {
  answerChange = () => Response.json({ ...resource, title: "Book" });
  const page = await open(() => useEditResource(resource));
  await act(() => page.current.change.mutateAsync({ title: "Book" }));
  expect(bodies).toEqual([{ title: "Book" }]);
  expect(sent).toEqual(["PATCH /resources/s", "GET /topics/t/resources"]);
});

test("a new resource is sent only once, even without a connection", async () => {
  answerChange = () => Promise.reject(new TypeError("Failed to fetch"));
  const page = await open(() => useAddResource("t"));
  await act(async () => {
    await expect(
      page.current.change.mutateAsync({ title: "Book", url: "https://example.org" }),
    ).rejects.toMatchObject({ code: "NETWORK_ERROR" });
  });
  expect(sent.filter((line) => line.startsWith("POST"))).toHaveLength(1);
});

test("deleting a resource that is already gone counts as deleted", async () => {
  answerChange = refuse(404, "NOT_FOUND");
  const page = await open(() => useDeleteResource(resource));
  await act(() => page.current.change.mutateAsync());
  expect(sent).toContain("GET /topics/t/resources");
});
