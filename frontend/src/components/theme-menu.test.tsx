import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { themeScript } from "@/lib/theme";
import { Menu, MenuContent } from "./menu";
import { ThemeMenu } from "./theme-menu";
import { ThemeSync } from "./theme-sync";

const html = document.documentElement;

/** Runs the same script the page runs in <head>. */
function loadPage() {
  delete html.dataset.theme;
  new Function(themeScript)();
}

function renderMenu() {
  return render(
    <Menu open>
      <MenuContent>
        <ThemeMenu />
      </MenuContent>
    </Menu>,
  );
}

function choice(name: string) {
  return screen.getByRole("menuitemradio", { name });
}

function isChecked(name: string) {
  return choice(name).getAttribute("aria-checked") === "true";
}

beforeEach(() => {
  localStorage.clear();
  loadPage();
});
afterEach(cleanup);

test("follows the device until the user chooses a theme", () => {
  renderMenu();
  expect(isChecked("System")).toBe(true);
  expect(html.dataset.theme).toBeUndefined();
});

test("applies a choice and keeps it after a reload", () => {
  const { unmount } = renderMenu();
  fireEvent.click(choice("Dark"));
  expect(html.dataset.theme).toBe("dark");

  unmount();
  loadPage();
  renderMenu();
  expect(html.dataset.theme).toBe("dark");
  expect(isChecked("Dark")).toBe(true);
});

test("can go back to following the device", () => {
  localStorage.setItem("theme", "light");
  loadPage();
  renderMenu();
  fireEvent.click(choice("System"));
  expect(html.dataset.theme).toBeUndefined();

  loadPage();
  expect(html.dataset.theme).toBeUndefined();
});

test("ignores a damaged saved value", () => {
  localStorage.setItem("theme", "purple");
  loadPage();
  renderMenu();
  expect(html.dataset.theme).toBeUndefined();
  expect(isChecked("System")).toBe(true);
});

test("follows a change made in another tab", () => {
  renderMenu();
  localStorage.setItem("theme", "dark");
  act(() => {
    window.dispatchEvent(
      new StorageEvent("storage", { key: "theme", newValue: "dark" }),
    );
  });
  expect(html.dataset.theme).toBe("dark");
  expect(isChecked("Dark")).toBe(true);
});

test("follows another tab while the menu is closed", () => {
  render(<ThemeSync />);
  localStorage.setItem("theme", "dark");
  window.dispatchEvent(
    new StorageEvent("storage", { key: "theme", newValue: "dark" }),
  );
  expect(html.dataset.theme).toBe("dark");
});

test("keeps a newer choice when an older change arrives from another tab", () => {
  renderMenu();
  fireEvent.click(choice("System"));
  fireEvent.click(choice("Dark"));
  act(() => {
    window.dispatchEvent(
      new StorageEvent("storage", { key: "theme", newValue: "light" }),
    );
  });
  expect(html.dataset.theme).toBe("dark");
  expect(isChecked("Dark")).toBe(true);
});

test("still changes the theme when storage is blocked", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  renderMenu();
  fireEvent.click(choice("Light"));
  expect(html.dataset.theme).toBe("light");
  expect(isChecked("Light")).toBe(true);
});
