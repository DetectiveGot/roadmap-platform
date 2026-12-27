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
};

/** Shows every topic, or as many as fit while the icons can still be seen. */
export function wholeView(graph: Arrangement, screen: Screen): View {
  const { margin } = screen;
  const room = {
    width: screen.width - margin.left - margin.right,
    height: screen.height - margin.top - margin.bottom,
  };
  const fits = Math.min(room.width / graph.width, room.height / graph.height);
  const zoom = Math.min(1, Math.max(MIN_ZOOM, fits));
  // In the middle if there is room. Otherwise it starts at the edge.
  const place = (start: number, space: number, size: number) =>
    start + Math.max(0, space - size * zoom) / 2;
  return {
    x: place(margin.left, room.width, graph.width),
    y: place(margin.top, room.height, graph.height),
    zoom,
  };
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
  { isSmall, selectedId }: { isSmall: boolean; selectedId: string | undefined },
): View {
  const whole = wholeView(graph, screen);
  if (isSmall || whole.zoom >= READABLE_ZOOM) return whole;

  const placed = cards.map((card) => ({ ...card, ...graph.positions[card.id] }));
  const selected = placed.find(({ id }) => id === selectedId);
  if (selected) {
    return {
      x: screen.width / 2 - (selected.x + selected.width / 2),
      y: screen.height / 2 - (selected.y + selected.height / 2),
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
