import { expect, test } from "vitest";
import type { LearningStatus, Topic } from "@/lib/api/topics";
import {
  ancestorsOf,
  blockedTopics,
  canHaveSubtopics,
  countStatuses,
  destinationsFor,
  effectsOfMove,
  readyToStudy,
  statusesByGroup,
} from "./topic-tree";

function topic(
  id: string,
  parent_id: string | null,
  status: LearningStatus | null,
  available = true,
): Topic {
  const time = "2020-01-05T00:00:00Z";
  return {
    id,
    roadmap_id: "r",
    parent_id,
    title: id,
    description: null,
    status,
    progress: 0,
    available,
    created_at: time,
    updated_at: time,
  };
}

const ids = (topics: Topic[]) => topics.map(({ id }) => id);

// Maths is open to study. Models needs Maths, so everything inside is blocked.
// The backend's order does not follow the tree.
const topics = [
  topic("maths", null, null),
  topic("models", null, null, false),
  topic("regression", "models", "not_started", false),
  topic("matrices", "maths", "not_started"),
  topic("vectors", "maths", "completed"),
  topic("limits", "maths", "in_progress"),
  topic("series", "maths", "not_started", false),
  topic("logic", null, "skipped"),
  topic("sets", null, "already_known"),
];

test("suggests available topics, with those in progress first", () => {
  expect(ids(readyToStudy(topics))).toEqual(["limits", "matrices"]);
});

test("lists only the highest blocked topic of a branch, in tree order", () => {
  expect(ids(blockedTopics(topics))).toEqual(["series", "models"]);
});

test("leaves out blocked branches with nothing left to study", () => {
  expect(
    blockedTopics([
      topic("models", null, null, false),
      topic("trees", "models", "skipped", false),
      topic("forests", "models", "completed", false),
      topic("known", null, "already_known", false),
    ]),
  ).toEqual([]);
});

test("counts only topics without subtopics", () => {
  expect(countStatuses(topics)).toEqual({
    completed: 1,
    already_known: 1,
    in_progress: 1,
    skipped: 1,
    not_started: 3,
  });
});

test("groups the progress blocks by top-level topic", () => {
  expect(statusesByGroup(topics)).toEqual([
    ["not_started", "completed", "in_progress", "not_started"],
    ["not_started"],
    ["skipped", "already_known"],
  ]);
});

test("finds every topic above one, closest first", () => {
  const deep = [...topics, topic("shapes", "matrices", "not_started")];
  expect(ids(ancestorsOf(deep, "shapes"))).toEqual(["matrices", "maths"]);
  expect(ancestorsOf(deep, "unknown")).toEqual([]);
});

// a > b > c, and d > e, and f on its own.
const deep = [
  topic("a", null, null),
  topic("b", "a", null),
  topic("c", "b", "skipped"),
  topic("d", null, null),
  topic("e", "d", "completed"),
  topic("f", null, "in_progress"),
];
const find = (id: string) => deep.find((item) => item.id === id)!;
const places = (id: string) =>
  destinationsFor(deep, find(id)).map((place) => [place.id, place.problem]);

test("offers every place except the topic itself and what is inside it", () => {
  expect(places("b")).toEqual([
    [null, null],
    ["a", "current"],
    ["d", null],
    // `b` brings `c` along, so this would make a fourth level.
    ["e", "too-deep"],
    ["f", null],
  ]);
  expect(places("a")).toEqual([
    [null, "current"],
    ["d", "too-deep"],
    ["e", "too-deep"],
    ["f", "too-deep"],
  ]);
  expect(places("f")).toContainEqual(["b", null]);
  expect(places("f")).toContainEqual(["c", "too-deep"]);
});

test("only the first two levels can have subtopics", () => {
  expect(["a", "b", "c"].map((id) => canHaveSubtopics(deep, id))).toEqual([
    true,
    true,
    false,
  ]);
});

test("finds the topics whose status changes with a move", () => {
  const effects = (id: string, parentId: string | null) => {
    const { newParent, emptied } = effectsOfMove(deep, find(id), parentId);
    return [newParent?.id, emptied?.id];
  };
  expect(effects("e", "f")).toEqual(["f", "d"]);
  expect(effects("e", null)).toEqual([undefined, "d"]);
  expect(effects("f", "e")).toEqual(["e", undefined]);
  expect(effects("f", "a")).toEqual([undefined, undefined]);
});
