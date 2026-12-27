import { expect, test } from "vitest";
import type { Dependency, Topic } from "@/lib/api/topics";
import { linkedTopics, prerequisiteChoices } from "./prerequisites";

const time = "2020-01-05T00:00:00Z";

const topic = (id: string, parent_id: string | null): Topic => ({
  id,
  roadmap_id: "r",
  parent_id,
  title: id,
  description: null,
  status: "not_started",
  progress: 0,
  available: true,
  created_at: time,
  updated_at: time,
});

/** Learn `prerequisite_id` before `dependent_id`. */
const link = (prerequisite_id: string, dependent_id: string): Dependency => ({
  prerequisite_id,
  dependent_id,
  created_at: time,
});

// algebra → limits → calculus → physics, and shapes has no links.
const topics = [
  topic("maths", null),
  topic("music", null),
  topic("physics", "maths"),
  topic("algebra", "maths"),
  topic("limits", "maths"),
  topic("calculus", "maths"),
  topic("shapes", "maths"),
  topic("rhythm", "music"),
];
const links = [
  link("algebra", "limits"),
  link("limits", "calculus"),
  link("calculus", "physics"),
];

function choices(id: string, from = links) {
  const chosen = topics.find((topic) => topic.id === id);
  if (!chosen) throw new Error(`No topic ${id}`);
  return prerequisiteChoices(topics, from, chosen).map((choice) => [
    choice.topic.id,
    choice.wouldLoop,
  ]);
}

test("finds what a topic needs and what needs it", () => {
  const { prerequisites, neededFor } = linkedTopics(topics, links, "limits");
  expect(prerequisites.map(({ id }) => id)).toEqual(["algebra"]);
  expect(neededFor.map(({ id }) => id)).toEqual(["calculus"]);
});

test("offers only topics with the same parent that are not added yet", () => {
  // `algebra` is already added, and `rhythm` is inside another topic.
  expect(choices("limits")).toEqual([
    ["physics", true],
    ["calculus", true],
    ["shapes", false],
  ]);
  expect(choices("maths")).toEqual([["music", false]]);
  expect(choices("rhythm")).toEqual([]);
});

test("refuses a circle through several topics, but allows a second path", () => {
  // physics needs calculus, which needs limits, which needs algebra.
  expect(choices("algebra")).toContainEqual(["physics", true]);
  expect(choices("physics")).toEqual([
    ["algebra", false],
    ["limits", false],
    ["shapes", false],
  ]);
});

test("stops even if the links already form a circle", () => {
  const circle = [link("algebra", "limits"), link("limits", "algebra")];
  expect(choices("algebra", circle)).not.toContainEqual(["limits", false]);
  expect(choices("shapes", circle)).toHaveLength(4);
});
