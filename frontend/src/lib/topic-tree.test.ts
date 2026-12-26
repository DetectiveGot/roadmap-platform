import { expect, test } from "vitest";
import type { LearningStatus, Topic } from "@/lib/api/topics";
import {
  ancestorsOf,
  blockedTopics,
  countStatuses,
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
