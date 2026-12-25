import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { errorMessage } from "./errors";

/**
 * A small stand-in for the backend and the browser's cookies. Like the real
 * backend, it ends the session when a refresh token is used twice.
 */
function createBackend() {
  const state = {
    accessToken: 1,
    refreshToken: 1,
    validAccessToken: 1,
    validRefreshToken: 1,
    sessionEnded: false,
    log: [] as string[],
    /** Replaces the next answer to a request, such as "POST /roadmaps". */
    next: new Map<string, () => Response>(),
    /** Holds back the answer to a refresh until this finishes. */
    refreshAnswer: Promise.resolve(),
  };

  function json(status: number, body: unknown) {
    return new Response(JSON.stringify(body), { status });
  }
  const unauthorized = () => json(401, { code: "UNAUTHORIZED", message: "" });

  async function fetch(url: string, init: RequestInit) {
    init.signal?.throwIfAborted();
    const call = `${init.method} ${url.replace("http://api.test", "")}`;
    state.log.push(call);
    // Cookies are read when a request leaves and change when its answer arrives.
    const { accessToken, refreshToken } = state;
    await new Promise((resolve) => setTimeout(resolve, 5));

    const override = state.next.get(call);
    if (override) {
      state.next.delete(call);
      return override();
    }
    if (call === "POST /auth/refresh") {
      if (refreshToken !== state.validRefreshToken) state.sessionEnded = true;
      if (state.sessionEnded) return unauthorized();
      const token = ++state.validRefreshToken;
      state.validAccessToken = token;
      await state.refreshAnswer;
      init.signal?.throwIfAborted();
      state.accessToken = token;
      state.refreshToken = token;
      return new Response(null, { status: 204 });
    }
    if (call === "POST /auth/logout") {
      const known = refreshToken === state.validRefreshToken;
      state.sessionEnded = true;
      return known ? new Response(null, { status: 204 }) : unauthorized();
    }
    if (state.sessionEnded || accessToken !== state.validAccessToken) {
      return unauthorized();
    }
    if (init.method === "DELETE") return new Response(null, { status: 204 });
    return json(init.method === "POST" ? 201 : 200, { call, sent: init.body });
  }

  return {
    state,
    fetch,
    expireLogin: () => void (state.validAccessToken = 0),
    count: (call: string) => state.log.filter((c) => c === call).length,
  };
}

/** jsdom has no Web Locks. Like the browser's, this is shared by all tabs. */
function createLocks() {
  const last = new Map<string, Promise<unknown>>();
  return {
    request(
      name: string,
      { signal }: { signal?: AbortSignal },
      task: () => Promise<unknown>,
    ) {
      const turn = (last.get(name) ?? Promise.resolve()).then(() => {
        signal?.throwIfAborted();
        return task();
      });
      last.set(name, turn.catch(() => {}));
      const cancelled = new Promise((_, reject) =>
        signal?.addEventListener("abort", () => reject(signal.reason)),
      );
      return Promise.race([turn, cancelled]);
    },
  };
}

/** Loads separate copies of the code, as a new tab would. */
async function openTab() {
  vi.resetModules();
  return (await import("./request")).request;
}

/** Makes the next refresh wait, and returns a function that lets it finish. */
function holdRefresh() {
  let release = () => {};
  backend.state.refreshAnswer = new Promise((resolve) => (release = resolve));
  return release;
}

/** Long enough for every request that is free to leave to have left. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 40));

let backend: ReturnType<typeof createBackend>;

beforeEach(() => {
  backend = createBackend();
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", vi.fn(backend.fetch));
  vi.stubGlobal("navigator", { locks: createLocks() });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const newRoadmap = { body: { title: "Botany" } };

test("fills in the address and sends the login cookies", async () => {
  const request = await openTab();
  await request("patch", "/roadmaps/{roadmap_id}", {
    params: { roadmap_id: "a/b" },
    body: { title: "Botany" },
  });
  expect(fetch).toHaveBeenCalledWith(
    "http://api.test/roadmaps/a%2Fb",
    expect.objectContaining({
      method: "PATCH",
      credentials: "include",
      body: '{"title":"Botany"}',
    }),
  );
});

test("returns nothing after a delete", async () => {
  const request = await openTab();
  const result = await request("delete", "/roadmaps/{roadmap_id}", {
    params: { roadmap_id: "1" },
  });
  expect(result).toBeUndefined();
});

test("refreshes an expired login and finishes the request", async () => {
  backend.expireLogin();
  const request = await openTab();
  await expect(request("post", "/roadmaps", newRoadmap)).resolves.toMatchObject({
    sent: '{"title":"Botany"}',
  });
  expect(backend.count("POST /auth/refresh")).toBe(1);
});

test("refreshes once for several requests in two tabs", async () => {
  backend.expireLogin();
  const tabA = await openTab();
  const tabB = await openTab();
  expect(tabA).not.toBe(tabB);

  await Promise.all([
    tabA("get", "/roadmaps"),
    tabA("get", "/auth/me"),
    tabB("get", "/roadmaps"),
    tabB("get", "/auth/me"),
  ]);
  expect(backend.count("POST /auth/refresh")).toBe(1);
  expect(backend.state.sessionEnded).toBe(false);
});

test("reports a session that is over without trying forever", async () => {
  backend.state.sessionEnded = true;
  const request = await openTab();
  await expect(request("get", "/roadmaps")).rejects.toMatchObject({
    code: "UNAUTHORIZED",
  });
  expect(backend.count("POST /auth/refresh")).toBe(1);
});

test("does not call a backend problem during refresh a sign-out", async () => {
  backend.expireLogin();
  backend.state.next.set(
    "POST /auth/refresh",
    () => new Response('{"code":"INTERNAL_ERROR"}', { status: 500 }),
  );
  const request = await openTab();
  await expect(request("get", "/roadmaps")).rejects.toMatchObject({
    code: "INTERNAL_ERROR",
  });
  await expect(request("get", "/roadmaps")).resolves.toBeDefined();
});

test("waits for another tab's refresh before logging out", async () => {
  backend.expireLogin();
  const release = holdRefresh();
  const tabA = await openTab();
  const tabB = await openTab();
  const loading = tabA("get", "/roadmaps");
  await settle();
  const loggingOut = tabB("post", "/auth/logout");
  await settle();
  expect(backend.count("POST /auth/refresh")).toBe(1);
  expect(backend.count("POST /auth/logout")).toBe(0);

  release();
  await expect(loading).resolves.toBeDefined();
  await expect(loggingOut).resolves.toBeUndefined();
});

test("can cancel a request that is waiting for another refresh", async () => {
  backend.expireLogin();
  const release = holdRefresh();
  const request = await openTab();
  const loading = request("get", "/roadmaps");
  await settle();
  const page = new AbortController();
  const waiting = request("get", "/auth/me", { signal: page.signal });
  await settle();
  page.abort();
  await expect(waiting).rejects.toMatchObject({ name: "AbortError" });

  release();
  await expect(loading).resolves.toBeDefined();
});

test("a stalled refresh does not block other requests for good", async () => {
  backend.expireLogin();
  const release = holdRefresh();
  const limit = new AbortController();
  vi.spyOn(AbortSignal, "timeout").mockReturnValue(limit.signal);
  const request = await openTab();
  const loading = request("get", "/roadmaps");
  await settle();
  limit.abort(new DOMException("Too slow", "TimeoutError"));
  release();
  await expect(loading).rejects.toMatchObject({ code: "NETWORK_ERROR" });

  vi.mocked(AbortSignal.timeout).mockRestore();
  await expect(request("get", "/roadmaps")).rejects.toMatchObject({
    code: "UNAUTHORIZED",
  });
});

test("does not refresh when logging out fails", async () => {
  backend.state.refreshToken = 0;
  const request = await openTab();
  await expect(request("post", "/auth/logout")).rejects.toMatchObject({
    code: "UNAUTHORIZED",
  });
  expect(backend.count("POST /auth/refresh")).toBe(0);
});

test("never sends a create again after losing the connection", async () => {
  backend.state.next.set("POST /roadmaps", () => {
    throw new TypeError("Failed to fetch");
  });
  const request = await openTab();
  await expect(request("post", "/roadmaps", newRoadmap)).rejects.toMatchObject({
    code: "NETWORK_ERROR",
  });
  expect(backend.count("POST /roadmaps")).toBe(1);
});

test("treats an answer that was cut off as a lost connection", async () => {
  backend.state.next.set(
    "POST /roadmaps",
    () => new Response('{"id":"1', { status: 201 }),
  );
  const request = await openTab();
  await expect(request("post", "/roadmaps", newRoadmap)).rejects.toMatchObject({
    code: "NETWORK_ERROR",
  });
  expect(backend.count("POST /roadmaps")).toBe(1);
});

test("keeps the backend's error code", async () => {
  backend.state.next.set(
    "GET /roadmaps",
    () => new Response('{"code":"NOT_FOUND"}', { status: 404 }),
  );
  const request = await openTab();
  await expect(request("get", "/roadmaps")).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
});

test("copes with an error that is not JSON", async () => {
  backend.state.next.set(
    "GET /roadmaps",
    () => new Response("Not Found", { status: 404 }),
  );
  const request = await openTab();
  await expect(request("get", "/roadmaps")).rejects.toMatchObject({
    code: "UNEXPECTED_RESPONSE",
  });
});

test("does not report a cancelled request as a lost connection", async () => {
  const request = await openTab();
  await expect(
    request("get", "/roadmaps", { signal: AbortSignal.abort() }),
  ).rejects.toMatchObject({ name: "AbortError" });
});

test("never shows the user a raw error", () => {
  expect(errorMessage(new TypeError("x is undefined"))).toBe(
    "Something went wrong. Try again in a moment.",
  );
});

/** Never runs. The type check fails if any of these mistakes is allowed. */
export async function mistakesTheEditorCatches() {
  const request = await openTab();
  // @ts-expect-error The address is misspelled.
  await request("get", "/roadmap");
  // @ts-expect-error The backend has no such action.
  await request("delete", "/roadmaps");
  // @ts-expect-error The roadmap id is missing.
  await request("get", "/roadmaps/{roadmap_id}");
  // @ts-expect-error The title is missing.
  await request("post", "/roadmaps", { body: {} });
  // @ts-expect-error Refreshing is automatic.
  await request("post", "/auth/refresh");
  const roadmaps = await request("get", "/roadmaps");
  // @ts-expect-error The backend does not send this field.
  return roadmaps[0].colour;
}
