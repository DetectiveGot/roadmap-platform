import { expect, test } from "vitest";
import { type ArrangeInput, arrange } from "./arrange";
import { type ArrowKey, firstCard, nextCard } from "./card-keys";

const place = (
  ids: string[],
  arrows: ArrangeInput["arrows"],
  direction: ArrangeInput["direction"] = "right",
) => {
  const cards = ids.map((id) => ({ id, width: 200, height: 72 }));
  const { positions } = arrange({ cards, arrows, direction, stepGap: 68 });
  return cards.map((card) => ({ ...card, ...positions[card.id] }));
};

test("follows the arrows sideways and the column up and down", () => {
  const cards = place(["A", "B", "C", "D"], [["A", "B"], ["A", "C"], ["C", "D"]]);
  const next = (from: string, key: ArrowKey) =>
    nextCard(cards, from, key, "right")?.id;
  const [upper, lower] = cards
    .filter(({ id }) => id === "B" || id === "C")
    .sort((a, b) => a.y - b.y)
    .map(({ id }) => id);
  expect(next(upper, "ArrowDown")).toBe(lower);
  expect(next(lower, "ArrowUp")).toBe(upper);
  expect(next("C", "ArrowRight")).toBe("D");
  expect(next("C", "ArrowLeft")).toBe("A");
  expect(next("A", "ArrowLeft")).toBeUndefined();
  expect(next("D", "ArrowDown")).toBeUndefined();
  expect(firstCard(cards, "right").id).toBe("A");
});

test("on phones the arrows point down", () => {
  const cards = place(["A", "B", "alone"], [["A", "B"]], "down");
  expect(nextCard(cards, "A", "ArrowDown", "down")?.id).toBe("B");
  expect(nextCard(cards, "B", "ArrowDown", "down")?.id).toBe("alone");
  expect(nextCard(cards, "A", "ArrowRight", "down")).toBeUndefined();
  expect(firstCard(cards, "down").id).toBe("A");
});

test("every card of a large group can be reached", () => {
  const ids = Array.from({ length: 100 }, (_, index) => `${index}`);
  const arrows = ids
    .slice(0, 80)
    .map((id, index): [string, string] => [id, `${index + 7}`]);
  const cards = place(ids, arrows);
  const reached = new Set<string>();
  const visit = (id: string) => {
    if (reached.has(id)) return;
    reached.add(id);
    for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"] as const) {
      const next = nextCard(cards, id, key, "right");
      if (next) visit(next.id);
    }
  };
  visit(firstCard(cards, "right").id);
  expect(reached.size).toBe(100);
});
