import { expect, test } from "vitest";
import { formatDay, formatPercent } from "./format";

test.each([
  [0, "0%"],
  [0.2, "1%"],
  [31.58, "32%"],
  [99.8, "99%"],
  [100, "100%"],
])("shows %d as %s", (progress, text) => {
  expect(formatPercent(progress)).toBe(text);
});

test("shows when something happened, in the user's own time zone", () => {
  const now = new Date(2026, 11, 25, 9);
  const at = (...date: [number, number, number, number, number]) =>
    formatDay(new Date(...date).toISOString(), now);

  expect(at(2026, 11, 25, 0, 1)).toBe("today");
  expect(at(2026, 11, 24, 23, 59)).toBe("24 Dec");
  expect(at(2025, 11, 25, 9, 0)).toBe("25 Dec 2025");
});
