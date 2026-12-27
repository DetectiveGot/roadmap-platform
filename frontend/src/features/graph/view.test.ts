import { expect, test } from "vitest";
import { cardDetail } from "./card-size";
import { openingView, viewShowing, wholeView } from "./view";

const margin = { top: 100, right: 50, bottom: 100, left: 50 };
/** With 1000 × 600 between the controls. */
const screen = { width: 1100, height: 800, margin };
const card = (id: string) => ({ id, width: 200, height: 100 });

const wide = {
  positions: { a: { x: 0, y: 300 }, b: { x: 0, y: 900 }, c: { x: 3000, y: 0 } },
  width: 3200,
  height: 1000,
};
const cards = [card("a"), card("b"), card("c")];
const large = { alwaysWhole: false, selectedId: undefined };

test("a graph with room is in the middle at its normal size", () => {
  expect(wholeView({ positions: {}, width: 400, height: 200 }, screen)).toEqual({
    x: 350,
    y: 300,
    zoom: 1,
  });
});

test("a graph that is too big is made smaller to fit", () => {
  const view = wholeView({ positions: {}, width: 2000, height: 600 }, screen);
  expect(view).toEqual({ x: 50, y: 250, zoom: 0.5 });
});

test("a huge graph keeps its icons visible and starts at the edge", () => {
  const huge = { positions: {}, width: 40_000, height: 40_000 };
  expect(wholeView(huge, screen)).toEqual({ x: 50, y: 100, zoom: 0.25 });
});

test("a huge graph shows the part with the most topics, not an empty corner", () => {
  const positions = {
    alone: { x: 0, y: 20_000 },
    a: { x: 30_000, y: 9_000 },
    b: { x: 30_000, y: 9_200 },
    c: { x: 39_800, y: 30_000 },
  };
  const huge = { positions, width: 40_000, height: 40_000 };
  // "a" is in the middle of the space between the controls: (550, 400).
  expect(wholeView(huge, screen)).toEqual({
    x: 550 - 30_000 * 0.25,
    y: 400 - 9_000 * 0.25,
    zoom: 0.25,
  });
});

test("a small group opens whole, also with a selected topic", () => {
  const options = { alwaysWhole: true, selectedId: "c" };
  expect(openingView(wide, cards, screen, options)).toEqual(
    wholeView(wide, screen),
  );
});

test("a large group opens whole if its cards can still be read", () => {
  const graph = { positions: {}, width: 500, height: 700 };
  const view = openingView(graph, [], screen, large);
  expect(view).toEqual(wholeView(graph, screen));
  expect(cardDetail(view.zoom, false)).toBe("full");
});

test("a large group opens at its first topic, big enough to read", () => {
  // "a" is the first card. The corner above it is empty.
  expect(openingView(wide, cards, screen, large)).toEqual({
    x: 50,
    y: -200,
    zoom: 1,
  });
});

test("on a phone, a tall group opens at its top topic, big enough to tap", () => {
  const phone = { width: 390, height: 640, margin, startsAtTop: true };
  const tall = {
    positions: { a: { x: 130, y: 0 }, b: { x: 0, y: 160 }, c: { x: 260, y: 160 } },
    width: 460,
    height: 1200,
  };
  expect(openingView(tall, cards, phone, large)).toEqual({ x: -35, y: 100, zoom: 1 });
  // With room for everything, it still starts at the top.
  const short = { positions: {}, width: 200, height: 100 };
  expect(openingView(short, [], phone, large)).toEqual({ x: 95, y: 100, zoom: 1 });
});

test("a large group opens with the selected topic in the middle", () => {
  const options = { alwaysWhole: false, selectedId: "c" };
  expect(openingView(wide, cards, screen, options)).toEqual({
    x: 550 - 3100,
    y: 400 - 50,
    zoom: 1,
  });
});

test("cards show less when zoomed out, and big cards keep their name longer", () => {
  expect([1, 0.7, 0.5].map((zoom) => cardDetail(zoom, false))).toEqual([
    "full",
    "name",
    "icon",
  ]);
  expect(cardDetail(0.5, true)).toBe("name");
  expect(cardDetail(0.3, true)).toBe("icon");
});

test("a card outside the screen is moved just inside it", () => {
  const show = (x: number, y: number, width = 200) =>
    viewShowing({ x: 0, y: 0, zoom: 1 }, { x, y, width, height: 100 }, screen);
  // Already visible, so nothing moves.
  expect(show(300, 300)).toEqual({ x: 0, y: 0, zoom: 1 });
  expect(show(1000, 300)).toEqual({ x: -150, y: 0, zoom: 1 });
  expect(show(-500, 0)).toEqual({ x: 550, y: 100, zoom: 1 });
  // Wider than the screen, so its start is what counts.
  expect(show(300, 300, 5000).x).toBe(-250);
});
