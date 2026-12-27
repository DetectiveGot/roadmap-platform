import type { ArrangeInput, Card } from "./arrange";

/*
 * Moving between cards with the arrow keys. Cards of the same step are in one
 * line: a column if the arrows point right, or a row if they point down.
 */

export type PlacedCard = Card & { x: number; y: number };
type Direction = ArrangeInput["direction"];

const KEYS = {
  ArrowLeft: { axis: "x", sign: -1 },
  ArrowRight: { axis: "x", sign: 1 },
  ArrowUp: { axis: "y", sign: -1 },
  ArrowDown: { axis: "y", sign: 1 },
} as const;
export type ArrowKey = keyof typeof KEYS;
export const isArrowKey = (key: string): key is ArrowKey => key in KEYS;

/** Which line a card is in, and how far along it, measured at its middle. */
function locate(card: PlacedCard, direction: Direction) {
  const x = Math.round(card.x + card.width / 2);
  const y = Math.round(card.y + card.height / 2);
  return direction === "right" ? { line: x, along: y } : { line: y, along: x };
}

/**
 * The card to move to, or `undefined` at the edge. Along a line this is the next
 * card. Across, it is the closest card of the next line. Every card can be
 * reached this way.
 */
export function nextCard(
  cards: PlacedCard[],
  fromId: string,
  key: ArrowKey,
  direction: Direction,
) {
  const from = cards.find(({ id }) => id === fromId);
  if (!from) return undefined;
  const { axis, sign } = KEYS[key];
  const here = locate(from, direction);
  const isAcross = axis === (direction === "right" ? "x" : "y");

  const ahead = cards.flatMap((card) => {
    const { line, along } = locate(card, direction);
    const lines = (line - here.line) * sign;
    const steps = along - here.along;
    if (isAcross) {
      return lines > 0 ? [{ card, first: lines, second: Math.abs(steps) }] : [];
    }
    return lines === 0 && steps * sign > 0
      ? [{ card, first: steps * sign, second: 0 }]
      : [];
  });
  ahead.sort((a, b) => a.first - b.first || a.second - b.second);
  return ahead[0]?.card;
}

/** Where Tab enters the graph when no topic is selected. */
export function firstCard(cards: PlacedCard[], direction: Direction) {
  const place = (card: PlacedCard) => locate(card, direction);
  return cards.toSorted(
    (a, b) =>
      place(a).line - place(b).line || place(a).along - place(b).along,
  )[0];
}
