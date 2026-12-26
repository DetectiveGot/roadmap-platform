import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { themeScript } from "@/lib/theme";
import { ThemePicker } from "./theme-picker";

const html = document.documentElement;

/** Runs the same script the page runs in <head>. */
function loadPage() {
  delete html.dataset.theme;
  new Function(themeScript)();
}

function isChecked(name: string) {
  return screen.getByRole<HTMLInputElement>("radio", { name }).checked;
}

beforeEach(() => {
  localStorage.clear();
  loadPage();
});
afterEach(cleanup);

test("follows the device until the user chooses a theme", () => {
  render(<ThemePicker />);
  expect(isChecked("System")).toBe(true);
  expect(html.dataset.theme).toBeUndefined();
});

test("applies a choice and keeps it after a reload", () => {
  const { unmount } = render(<ThemePicker />);
  fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
  expect(html.dataset.theme).toBe("dark");

  unmount();
  loadPage();
  render(<ThemePicker />);
  expect(html.dataset.theme).toBe("dark");
  expect(isChecked("Dark")).toBe(true);
});

test("can go back to following the device", () => {
  localStorage.setItem("theme", "light");
  loadPage();
  render(<ThemePicker />);
  fireEvent.click(screen.getByRole("radio", { name: "System" }));
  expect(html.dataset.theme).toBeUndefined();

  loadPage();
  expect(html.dataset.theme).toBeUndefined();
});

test("ignores a damaged saved value", () => {
  localStorage.setItem("theme", "purple");
  loadPage();
  render(<ThemePicker />);
  expect(html.dataset.theme).toBeUndefined();
  expect(isChecked("System")).toBe(true);
});

test("follows a change made in another tab", () => {
  render(<ThemePicker />);
  localStorage.setItem("theme", "dark");
  act(() => {
    window.dispatchEvent(
      new StorageEvent("storage", { key: "theme", newValue: "dark" }),
    );
  });
  expect(html.dataset.theme).toBe("dark");
  expect(isChecked("Dark")).toBe(true);
});

test("keeps a newer choice when an older change arrives from another tab", () => {
  render(<ThemePicker />);
  fireEvent.click(screen.getByRole("radio", { name: "System" }));
  fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
  act(() => {
    window.dispatchEvent(
      new StorageEvent("storage", { key: "theme", newValue: "light" }),
    );
  });
  expect(html.dataset.theme).toBe("dark");
  expect(isChecked("Dark")).toBe(true);
});

test("selects nothing until the browser has read the saved theme", () => {
  localStorage.setItem("theme", "dark");
  loadPage();
  const container = document.createElement("div");
  document.body.append(container);
  container.innerHTML = renderToString(<ThemePicker />);
  const fieldset = () => container.querySelector("fieldset");
  expect(container.querySelector("input[checked]")).toBeNull();
  expect(fieldset()?.disabled).toBe(true);

  render(<ThemePicker />, { container, hydrate: true });
  expect(fieldset()?.disabled).toBe(false);
  expect(isChecked("Dark")).toBe(true);
});

test("still changes the theme when storage is blocked", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  render(<ThemePicker />);
  fireEvent.click(screen.getByRole("radio", { name: "Light" }));
  expect(html.dataset.theme).toBe("light");
  expect(isChecked("Light")).toBe(true);
});
