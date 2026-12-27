import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { request } from "@/lib/api/request";
import { guardLeaving } from "@/lib/leave-guard";
import { AccountMenu } from "./account-menu";
import { SessionGate } from "./session-gate";

type Answer = () => Response | Promise<Response>;

const ok: Answer = () => new Response(null, { status: 204 });
const signedOut: Answer = () =>
  new Response('{"code":"UNAUTHORIZED"}', { status: 401 });
const broken: Answer = () =>
  new Response('{"code":"INTERNAL_ERROR"}', { status: 500 });
const offline: Answer = () => Promise.reject(new TypeError("Failed to fetch"));
const user: Answer = () =>
  new Response(
    JSON.stringify({ id: "1", name: "G. Rivera", email: "g@example.org" }),
  );

let answers: Record<string, Answer>;

beforeEach(() => {
  answers = {
    "GET /auth/me": user,
    "POST /auth/refresh": signedOut,
    "POST /auth/logout": ok,
    "GET /roadmaps": signedOut,
  };
  window.history.replaceState(null, "", "/");
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    init.signal?.throwIfAborted();
    return answers[`${init.method} ${url.replace("http://api.test", "")}`]();
  });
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

function open(address = "/") {
  window.history.replaceState(null, "", address);
  // Strict mode runs effects twice, as `next dev` does.
  render(
    <StrictMode>
      <SessionGate>
        <AccountMenu />
        <p>Private page</p>
      </SessionGate>
    </StrictMode>,
  );
}

async function chooseLogOut() {
  fireEvent.keyDown(await screen.findByRole("button", { name: "Account" }), {
    key: "Enter",
  });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Log out" }));
}

test("shows the page and account to a signed-in user", async () => {
  open();
  await screen.findByText("Private page");
  fireEvent.keyDown(screen.getByRole("button", { name: "Account" }), {
    key: "Enter",
  });
  await screen.findByText("G. Rivera");
  await screen.findByText("g@example.org");
});

test("shows sign-in instead of the page to anyone else", async () => {
  let answer = () => {};
  const checked = new Promise<void>((resolve) => (answer = resolve));
  answers["GET /auth/me"] = () => checked.then(signedOut);
  open();
  await screen.findByRole("status");
  expect(screen.queryByText("Private page")).toBeNull();

  answer();
  await screen.findByText("Plan what you learn");
  expect(screen.queryByText("Private page")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

test.each(["cancelled", "failed"])(
  "explains a %s Google sign-in once",
  async (reason) => {
    answers["GET /auth/me"] = signedOut;
    open(`/?auth_error=${reason}`);
    expect((await screen.findByRole("alert")).textContent).toContain(
      "didn’t finish",
    );
    expect(window.location.search).toBe("");
  },
);

test("ignores a sign-in problem when already signed in", async () => {
  open("/?auth_error=failed");
  await screen.findByText("Private page");
  expect(window.location.search).toBe("");
});

test("does not show sign-in when the server can't be reached", async () => {
  answers["GET /auth/me"] = offline;
  open();
  await screen.findByText("Your account didn’t load");

  answers["GET /auth/me"] = user;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("Private page");
});

test("asks to sign in again when the session ends during use", async () => {
  open();
  await screen.findByText("Private page");
  await act(() => request("get", "/roadmaps").catch(() => {}));
  await screen.findByText("Sign in to continue");
  expect(screen.queryByText("Private page")).toBeNull();
});

test("logs out and moves focus to the new screen", async () => {
  open();
  await chooseLogOut();
  const heading = await screen.findByText("Plan what you learn");
  // The menu gives focus back a moment after it closes.
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  expect(document.activeElement).toBe(heading);
});

test("hides the page when another tab logs out", async () => {
  open();
  await screen.findByText("Private page");
  answers["GET /auth/me"] = signedOut;
  const otherTab = new BroadcastChannel("session");
  otherTab.postMessage(null);
  await screen.findByText("Plan what you learn");
  otherTab.close();
});

test("tells other tabs about logging out", async () => {
  const otherTab = new BroadcastChannel("session");
  const told = new Promise<void>((resolve) => {
    otherTab.onmessage = ({ data }) => data === null && resolve();
  });
  open();
  await chooseLogOut();
  await told;
  otherTab.close();
});

test("counts an already ended session as logged out", async () => {
  answers["POST /auth/logout"] = signedOut;
  open();
  await chooseLogOut();
  await screen.findByText("Plan what you learn");
});

test("says so when logging out fails, and lets the user try again", async () => {
  answers["POST /auth/logout"] = broken;
  open();
  await chooseLogOut();
  expect((await screen.findByRole("alert")).textContent).toContain(
    "You may still be signed in.",
  );

  answers["POST /auth/logout"] = ok;
  fireEvent.click(screen.getByRole("menuitem", { name: "Log out" }));
  await screen.findByText("Plan what you learn");
});

test("a late answer does not turn logging out into an ended session", async () => {
  let answerLate = () => {};
  answers["GET /roadmaps"] = () =>
    new Promise((resolve) => (answerLate = () => resolve(signedOut())));
  open();
  await screen.findByText("Private page");
  const late = request("get", "/roadmaps").catch(() => {});
  await chooseLogOut();
  await screen.findByText("Plan what you learn");

  answers["GET /roadmaps"] = signedOut;
  await act(async () => {
    answerLate();
    await late;
  });
  await waitFor(() => screen.getByText("Plan what you learn"));
});

test("switches user when someone else signs in from another tab", async () => {
  open();
  await screen.findByText("Private page");
  const otherTab = new BroadcastChannel("session");

  // The same user in another tab changes nothing, so tabs never loop.
  answers["GET /auth/me"] = broken;
  otherTab.postMessage("1");
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.getByText("Private page")).toBeDefined();

  let answerNow: (() => void) | undefined;
  answers["GET /auth/me"] = () =>
    new Promise((resolve) => {
      answerNow = () =>
        resolve(
          Response.json({ id: "2", name: "Kim", email: "kim@example.org" }),
        );
    });
  otherTab.postMessage("2");
  await waitFor(() => expect(screen.queryByText("Private page")).toBeNull());

  const heard = new Promise((resolve) => {
    otherTab.onmessage = ({ data }) => resolve(data);
  });
  await waitFor(() => expect(answerNow).toBeDefined());
  answerNow?.();
  await screen.findByText("Private page");
  expect(await heard).toBe("2");
  otherTab.close();
});

test("logging out waits for a note, and removes copies of unsaved text", async () => {
  sessionStorage.setItem("unsaved-note:1:t", "text");
  let leave = false;
  const stop = guardLeaving({ hasUnsaved: () => true, ask: async () => leave });
  open();
  await chooseLogOut();
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  expect(screen.getByText("Private page")).toBeDefined();
  expect(sessionStorage).toHaveLength(1);
  leave = true;
  await chooseLogOut();
  await waitFor(() => expect(screen.queryByText("Private page")).toBeNull());
  expect(sessionStorage).toHaveLength(0);
  stop();
});
