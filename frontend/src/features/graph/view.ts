import type { Arrangement, Card } from "./arrange";
import { MIN_ZOOM, READABLE_ZOOM } from "./card-size";

/*
 * Works out which part of the graph is on the screen. In the result, `x` and `y`
 * are how far the graph is moved from the top left corner of the screen.
 */

export type View = { x: number; y: number; zoom: number };

/** The space for the graph, and the edges of it that the controls cover. */
export type Screen = {
  width: number;
  height: number;
  margin: { top: number; right: number; bottom: number; left: number };
  /** Starts at the top instead of in the middle. */
  startsAtTop?: boolean;
};

/**
 * Shows every topic. If they do not all fit while the icons can still be seen, it
 * shows the part with the most topics.
 */
export function wholeView(graph: Arrangement, screen: Screen): View {
  const { margin } = screen;
  const room = {
    width: screen.width - margin.left - margin.right,
    height: screen.height - margin.top - margin.bottom,
  };
  const fits = Math.min(room.width / graph.width, room.height / graph.height);
  const zoom = Math.min(1, Math.max(MIN_ZOOM, fits));
  const busiest = busiestCard(Object.values(graph.positions), {
    width: room.width / zoom,
    height: room.height / zoom,
  });
  const place = (start: number, space: number, size: number, card: number) => {
    const unused = space - size * zoom;
    if (unused >= 0) return start + unused / 2;
    // The card is in the middle, unless that leaves space beyond the graph's edge.
    return start + Math.min(0, Math.max(unused, space / 2 - card * zoom));
  };
  return {
    x: place(margin.left, room.width, graph.width, busiest.x),
    y: screen.startsAtTop
      ? margin.top
      : place(margin.top, room.height, graph.height, busiest.y),
    zoom,
  };
}

type Point = { x: number; y: number };

/** The card with the most others around it, in an area of this size. */
function busiestCard(cards: Point[], area: { width: number; height: number }) {
  let busiest: Point = { x: 0, y: 0 };
  let most = 0;
  for (const card of cards) {
    const count = cards.filter(
      ({ x, y }) =>
        Math.abs(x - card.x) <= area.width / 2 &&
        Math.abs(y - card.y) <= area.height / 2,
    ).length;
    if (count > most) {
      most = count;
      busiest = card;
    }
  }
  return busiest;
}

/** Moves the graph just enough to bring a card between the controls. */
export function viewShowing(
  view: View,
  card: { x: number; y: number; width: number; height: number },
  { width, height, margin }: Screen,
): View {
  const move = (start: number, size: number, first: number, last: number) => {
    const end = start + size;
    if (start < first) return first - start;
    // A card larger than the space shows its start.
    return end > last ? Math.max(last - end, first - start) : 0;
  };
  const { x, y, zoom } = view;
  return {
    x: x + move(x + card.x * zoom, card.width * zoom, margin.left, width - margin.right),
    y: y + move(y + card.y * zoom, card.height * zoom, margin.top, height - margin.bottom),
    zoom,
  };
}

/** Where a group opens: see "Opening a level" in docs/frontend-design.md. */
export function openingView(
  graph: Arrangement,
  cards: Card[],
  screen: Screen,
  {
    alwaysWhole,
    selectedId,
  }: { alwaysWhole: boolean; selectedId: string | undefined },
): View {
  const whole = wholeView(graph, screen);
  if (alwaysWhole || whole.zoom >= READABLE_ZOOM) return whole;

  const placed = cards.map((card) => ({ ...card, ...graph.positions[card.id] }));
  const selected = placed.find(({ id }) => id === selectedId);
  if (selected) {
    return {
      x: screen.width / 2 - (selected.x + selected.width / 2),
      y: screen.height / 2 - (selected.y + selected.height / 2),
      zoom: 1,
    };
  }
  if (screen.startsAtTop) {
    const first = placed.reduce((a, b) =>
      b.y < a.y || (b.y === a.y && b.x < a.x) ? b : a,
    );
    return {
      x: screen.width / 2 - (first.x + first.width / 2),
      y: screen.margin.top - first.y,
      zoom: 1,
    };
  }
  // The top left corner of a large graph can be empty, so start at a card.
  const left = Math.min(...placed.map(({ x }) => x));
  const top = Math.min(
    ...placed.filter(({ x }) => x === left).map(({ y }) => y),
  );
  return { x: screen.margin.left - left, y: screen.margin.top - top, zoom: 1 };
}
