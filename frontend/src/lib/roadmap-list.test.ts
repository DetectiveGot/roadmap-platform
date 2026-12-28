import { expect, test } from "vitest";
import { readRoadmapList, toImport } from "./roadmap-list";

const list = (...lines: string[]) =>
  readRoadmapList(["# Roadmap", ...lines].join("\n"));
const problems = (...lines: string[]) =>
  list(...lines).problems.map(({ line, title }) => `${line}: ${title}`);
const levels = (...lines: string[]) =>
  list(...lines).topics.map(({ title, level }) => `${title} ${level}`);

test("reads the example from the page", () => {
  const read = readRoadmapList(`# Machine learning
Learn the basics and build a first model.

- Mathematics: The basics you need first
  - Probability
  - Statistics (needs: Probability)
- ML fundamentals (needs: Mathematics)
`);
  expect(read.problems).toEqual([]);
  expect(toImport(read)).toEqual({
    roadmap: {
      title: "Machine learning",
      description: "Learn the basics and build a first model.",
    },
    topics: [
      {
        ref: 1,
        parent_ref: null,
        title: "Mathematics",
        description: "The basics you need first",
      },
      { ref: 2, parent_ref: 1, title: "Probability", description: null },
      { ref: 3, parent_ref: 1, title: "Statistics", description: null },
      { ref: 4, parent_ref: null, title: "ML fundamentals", description: null },
    ],
    dependencies: [
      { prerequisite_ref: 2, dependent_ref: 3 },
      { prerequisite_ref: 1, dependent_ref: 4 },
    ],
  });
});

test("an empty box has no topics and no problems", () => {
  expect(readRoadmapList(" \n\n")).toEqual({
    title: "",
    description: null,
    topics: [],
    problems: [],
  });
});

test("reads an answer copied with its code block and Windows line ends", () => {
  const read = readRoadmapList("```text\r\n# Go\r\n* Basics\r\n\t* Types\r\n```");
  expect(read.problems).toEqual([]);
  expect(read.title).toBe("Go");
  expect(read.topics.map((topic) => topic.level)).toEqual([1, 2]);
});

test("finds the level from the spaces before the dash", () => {
  expect(levels("- A", "  - B", "    - C", "  - D", "- E")).toEqual([
    "A 1",
    "B 2",
    "C 3",
    "D 2",
    "E 1",
  ]);
  // Four spaces for each level work too.
  expect(levels("- A", "    - B", "        - C", "    - D")).toEqual([
    "A 1",
    "B 2",
    "C 3",
    "D 2",
  ]);
  // One extra space is a slip, not a subtopic.
  expect(levels("- A", " - B", "  - C", "- D")).toEqual([
    "A 1",
    "B 1",
    "C 2",
    "D 1",
  ]);
});

test("separates the name, the description and the prerequisites", () => {
  const read = list(
    "- Regression (linear)",
    "- std::vector: Lists that grow: the basics (needs: regression  (Linear))",
    "- Sorting (Needs: std::vector, Regression (linear), std::vector): Put in order",
  );
  expect(read.problems).toEqual([]);
  expect(
    read.topics.map(({ title, description, needs }) => [
      title,
      description,
      needs,
    ]),
  ).toEqual([
    ["Regression (linear)", null, []],
    ["std::vector", "Lists that grow: the basics", [1]],
    ["Sorting", "Put in order", [2, 1]],
  ]);
});

test("explains prerequisites it can't connect", () => {
  const { problems: found } = list(
    "- Maths",
    "  - Probability",
    "  - Statistics (needs: Probabilty)",
    "- Models (needs: Probability)",
    "- Testing (needs: Testing)",
    "- Twice",
    "- twice",
    "- Last (needs: Twice)",
  );
  expect(found).toEqual([
    {
      line: 4,
      title: "Statistics needs “Probabilty”",
      detail: "No topic in the same group has that name. Check the spelling.",
    },
    {
      line: 5,
      title: "Models needs “Probability”",
      detail:
        "That topic is in another group. A prerequisite must be in the same group.",
    },
    {
      line: 6,
      title: "Testing needs itself",
      detail: "Remove the topic from its own prerequisites.",
    },
    {
      line: 9,
      title: "Last needs “Twice”",
      detail:
        "More than one topic in the same group has that name. Give them different names.",
    },
  ]);
});

test("finds prerequisites in a circle once", () => {
  expect(
    list(
      "- A (needs: C)",
      "- B (needs: A)",
      "- C (needs: B)",
      "- D (needs: A)",
    ).problems,
  ).toEqual([
    {
      line: 2,
      title: "Prerequisites in a circle",
      detail:
        "A needs C needs B needs A. Remove one of these prerequisites.",
    },
  ]);
  // Two ways to the same topic are not a circle.
  expect(
    problems("- A", "- B (needs: A)", "- C (needs: A)", "- D (needs: B, C)"),
  ).toEqual([]);
});

test("finds topics below the third level", () => {
  expect(
    list("- A", "  - B", "    - C", "      - Choosing k").problems,
  ).toEqual([
    {
      line: 5,
      title: "“Choosing k” is too deep",
      detail:
        "It’s on level 4, and a roadmap can have three. Move it up a level, or remove it.",
    },
  ]);
});

test("finds lines it can't read, in the order of the list", () => {
  expect(
    problems(
      "A description",
      "- A",
      "1. Second",
      "## Part two",
      "# Another roadmap",
      "-",
      "- B (needs: A",
    ),
  ).toEqual([
    "4: Can’t read “1. Second”",
    "5: Can’t read “## Part two”",
    "6: “# Another roadmap” is a second title",
    "7: A topic has no name",
    "8: The prerequisites of “B” have no end",
  ]);
  expect(readRoadmapList("Here is your roadmap:\n- A").problems).toMatchObject([
    { line: 1, title: "Can’t read “Here is your roadmap:”" },
    { line: 1, title: "The roadmap has no title" },
  ]);
});

test("limits the topics and prerequisites", () => {
  const names = Array.from({ length: 501 }, (_, i) => `T${i + 1}`);
  expect(problems(...names.slice(0, 500).map((name) => `- ${name}`))).toEqual(
    [],
  );
  expect(problems(...names.map((name) => `- ${name}`))).toEqual([
    "502: The list has 501 topics",
  ]);
  // Each topic needs all the ones before it: 45 topics make 990, 46 make 1,035.
  const dense = (count: number) =>
    names
      .slice(0, count)
      .map((name, i) => `- ${name} (needs: ${names.slice(0, i).join(", ")})`);
  expect(problems(...dense(45))).toEqual([]);
  expect(problems(...dense(46))).toEqual([
    "47: The list has 1,035 prerequisites",
  ]);
});
