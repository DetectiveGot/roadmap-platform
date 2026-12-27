import { expect, test } from "vitest";
import { arrange, type ArrangeInput } from "./arrange";

function arrangeCards(
  ids: string[],
  arrows: ArrangeInput["arrows"],
  direction: ArrangeInput["direction"] = "right",
) {
  const cards = ids.map((id) => ({ id, width: 200, height: 70 }));
  return arrange({ cards, arrows, direction, stepGap: 70 });
}

/** Cards that cover each other, as "a b". */
function overlaps({ positions }: ReturnType<typeof arrange>) {
  const cards = Object.entries(positions);
  return cards.flatMap(([a, p], index) =>
    cards
      .slice(index + 1)
      .filter(([, q]) => Math.abs(p.x - q.x) < 200 && Math.abs(p.y - q.y) < 70)
      .map(([b]) => `${a} ${b}`),
  );
}

test("puts each card after the ones it needs", () => {
  // The shortcut from a to c must not pull c beside b.
  const { positions } = arrangeCards(
    ["c", "b", "a"],
    [
      ["a", "b"],
      ["b", "c"],
      ["a", "c"],
    ],
  );
  expect(positions.a.x).toBe(0);
  expect(positions.b.x).toBe(270);
  expect(positions.c.x).toBe(540);
});

test("runs from top to bottom when asked", () => {
  const { positions } = arrangeCards(["a", "b"], [["a", "b"]], "down");
  expect(positions).toEqual({ a: { x: 0, y: 0 }, b: { x: 0, y: 140 } });
});

test("puts cards without arrows in rows below the others", () => {
  const alone = ["c", "d", "e", "f", "g"];
  const { positions, height } = arrangeCards(["a", "b", ...alone], [["a", "b"]]);
  const [first, , , fourth, fifth] = alone.map((id) => positions[id]);
  expect(first.y).toBeGreaterThan(positions.a.y + 70);
  expect(fourth.y).toBe(first.y);
  expect(fifth).toEqual({ x: 0, y: first.y + 118 });
  expect(height).toBe(fifth.y + 70);
});

test("uses one row for a small group without arrows, and one column going down", () => {
  const ids = ["a", "b", "c"];
  expect(arrangeCards(ids, [])).toMatchObject({ width: 740, height: 70 });
  expect(arrangeCards(ids, [], "down")).toMatchObject({ width: 200, height: 306 });
});

test("arranges nothing", () => {
  expect(arrangeCards([], [])).toEqual({ positions: {}, width: 0, height: 0 });
});

test("gives every card in a large group its own place", () => {
  const ids = Array.from({ length: 100 }, (_, index) => `t${index}`);
  const arrows = ids.slice(0, 80).flatMap((id, index): ArrangeInput["arrows"] =>
    [index * 2 + 1, index * 2 + 2]
      .filter((next) => next < 80)
      .map((next) => [id, `t${next}`]),
  );
  const result = arrangeCards(ids, arrows);
  expect(Object.keys(result.positions)).toHaveLength(100);
  expect(overlaps(result)).toEqual([]);
});
