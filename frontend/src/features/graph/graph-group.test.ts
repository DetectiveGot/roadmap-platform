import { expect, test } from "vitest";
import type { Dependency, Topic } from "@/lib/api/topics";
import { findGroup, markTopics } from "./graph-group";

const time = "2020-01-05T00:00:00Z";
const topic = (id: string, parent_id: string | null, isParent = false): Topic => ({
  id,
  roadmap_id: "r",
  parent_id,
  title: id,
  description: null,
  status: isParent ? null : "not_started",
  progress: 0,
  available: true,
  created_at: time,
  updated_at: time,
});
const link = (prerequisite_id: string, dependent_id: string): Dependency => ({
  prerequisite_id,
  dependent_id,
  created_at: time,
});

// The example in FR-24.
const topics = [
  topic("maths", null, true),
  topic("ml", null, true),
  topic("vectors", "maths"),
  topic("supervised", "ml"),
  topic("regression", "ml"),
  topic("evaluation", "ml"),
];
const links = [
  link("maths", "ml"),
  link("supervised", "regression"),
  link("regression", "evaluation"),
];

function show(address: { topic?: string; group?: string }) {
  const group = findGroup(topics, links, { topic: null, group: null, ...address });
  return (
    group && {
      parent: group.parent?.id ?? null,
      topics: group.topics.map(({ id }) => id),
      links: group.links.map((l) => `${l.prerequisite_id} > ${l.dependent_id}`),
      selected: group.selected?.id ?? null,
    }
  );
}

const topLevel = {
  parent: null,
  topics: ["maths", "ml"],
  links: ["maths > ml"],
  selected: null,
};
const insideMl = {
  parent: "ml",
  topics: ["supervised", "regression", "evaluation"],
  links: ["supervised > regression", "regression > evaluation"],
  selected: null,
};

test("opens the top level, or the subtopics of a topic", () => {
  expect(show({})).toEqual(topLevel);
  expect(show({ group: "ml" })).toEqual(insideMl);
});

test("opens the group a selected topic belongs to", () => {
  expect(show({ topic: "regression" })).toEqual({
    ...insideMl,
    selected: "regression",
  });
  // A selected parent stays on its own level. Its subtopics are not opened.
  expect(show({ topic: "ml" })).toEqual({ ...topLevel, selected: "ml" });
});

test("shows a topic without subtopics in its own group instead of an empty graph", () => {
  expect(show({ group: "vectors" })).toEqual({
    parent: "maths",
    topics: ["vectors"],
    links: [],
    selected: "vectors",
  });
});

test("finds nothing for a deleted topic", () => {
  expect(show({ topic: "gone" })).toBeNull();
  expect(show({ group: "gone" })).toBeNull();
});

test("leaves out links to deleted topics and to other groups", () => {
  const broken = [...links, link("gone", "ml"), link("vectors", "regression")];
  const group = findGroup(topics, broken, { topic: null, group: "ml" });
  expect(group?.links).toHaveLength(2);
});

test("marks the topics linked to the selected one", () => {
  const select = (id: string) =>
    findGroup(topics, links, { topic: id, group: null });
  expect([...markTopics(select("regression")!)]).toEqual([
    ["regression", "selected"],
    ["supervised", "prerequisite"],
    ["evaluation", "neededFor"],
  ]);
  const nothingSelected = findGroup(topics, links, { topic: null, group: "ml" });
  expect(markTopics(nothingSelected!).size).toBe(0);
});
