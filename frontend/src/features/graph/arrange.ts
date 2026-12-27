import { Graph, layout } from "@dagrejs/dagre";

/*
 * Works out where each card of a group goes. It knows nothing about topics or the
 * screen, so it can run in the background and be tested on its own.
 */

export type Card = { id: string; width: number; height: number };

export type ArrangeInput = {
  cards: Card[];
  /** The arrow points from the first card to the second. */
  arrows: [from: string, to: string][];
  /** Where the arrows point. Phones use "down" for small groups. */
  direction: "right" | "down";
  /** The space between one step and the next, where the arrows are drawn. */
  stepGap: number;
};

export type Arrangement = {
  /** The top left corner of each card. */
  positions: Record<string, { x: number; y: number }>;
  width: number;
  height: number;
};

/** The space between cards that are beside each other in the same step. */
const CARD_GAP = 48;
/** Cards without arrows use at least this many columns. */
const MIN_COLUMNS = 4;

export function arrange(input: ArrangeInput): Arrangement {
  const linkedIds = new Set(input.arrows.flat());
  const linked = arrangeLinked(
    input,
    input.cards.filter((card) => linkedIds.has(card.id)),
  );
  const alone = arrangeAlone(
    input,
    input.cards.filter((card) => !linkedIds.has(card.id)),
    linked.width,
  );
  if (linked.height === 0) return alone;
  if (alone.height === 0) return linked;

  // Cards without arrows go below, with extra space so they read as a separate part.
  const top = linked.height + CARD_GAP * 2;
  const positions = { ...linked.positions };
  for (const [id, { x, y }] of Object.entries(alone.positions)) {
    positions[id] = { x, y: y + top };
  }
  return {
    positions,
    width: Math.max(linked.width, alone.width),
    height: top + alone.height,
  };
}

/** Dagre puts each card after everything it needs, with few crossing arrows. */
function arrangeLinked(
  { arrows, direction, stepGap }: ArrangeInput,
  cards: Card[],
): Arrangement {
  if (cards.length === 0) return { positions: {}, width: 0, height: 0 };
  const graph = new Graph();
  graph.setGraph({
    rankdir: direction === "right" ? "LR" : "TB",
    ranksep: stepGap,
    nodesep: CARD_GAP,
  });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const { id, width, height } of cards) graph.setNode(id, { width, height });
  for (const [from, to] of arrows) graph.setEdge(from, to);
  layout(graph);

  // Dagre gives the centre of each card. The screen needs the top left corner.
  const corners = cards.map((card) => {
    const { x, y } = graph.node(card.id);
    return { ...card, x: x - card.width / 2, y: y - card.height / 2 };
  });
  const left = Math.min(...corners.map(({ x }) => x));
  const top = Math.min(...corners.map(({ y }) => y));
  return {
    positions: Object.fromEntries(
      corners.map(({ id, x, y }) => [id, { x: x - left, y: y - top }]),
    ),
    width: Math.max(...corners.map(({ x, width }) => x + width)) - left,
    height: Math.max(...corners.map(({ y, height }) => y + height)) - top,
  };
}

/** Rows as wide as the cards above. Dagre would make one very tall column. */
function arrangeAlone(
  { direction, stepGap }: ArrangeInput,
  cards: Card[],
  widthAbove: number,
): Arrangement {
  if (cards.length === 0) return { positions: {}, width: 0, height: 0 };
  const cellWidth = Math.max(...cards.map((card) => card.width)) + stepGap;
  const columns =
    direction === "down"
      ? 1
      : Math.max(
          MIN_COLUMNS,
          Math.ceil(Math.sqrt(cards.length)),
          Math.floor((widthAbove + stepGap) / cellWidth),
        );

  const positions: Arrangement["positions"] = {};
  let y = 0;
  for (let start = 0; start < cards.length; start += columns) {
    const row = cards.slice(start, start + columns);
    row.forEach(({ id }, column) => {
      positions[id] = { x: column * cellWidth, y };
    });
    y += Math.max(...row.map((card) => card.height)) + CARD_GAP;
  }
  return {
    positions,
    width: Math.min(columns, cards.length) * cellWidth - stepGap,
    height: y - CARD_GAP,
  };
}
