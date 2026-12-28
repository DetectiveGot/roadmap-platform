import type { components } from "@/lib/api/schema";

/*
 * Reads the text on "Create from a list". Section 9.12 of docs/frontend-design.md
 * describes the format. The backend checks the same rules again.
 */

const MAX_LEVELS = 3;
const MAX_TOPICS = 500;
const MAX_PREREQUISITES = 1000;

export type ListTopic = {
  /** Its place in the list, from 1. It connects topics until they have IDs. */
  ref: number;
  parentRef: number | null;
  level: number;
  line: number;
  title: string;
  description: string | null;
  /** The refs of its prerequisites. */
  needs: number[];
};

export type ListProblem = { line: number; title: string; detail: string };

export type RoadmapList = {
  title: string;
  description: string | null;
  topics: ListTopic[];
  /** In the order of the list. It can be created only without any. */
  problems: ListProblem[];
};

/** A topic while reading, before its prerequisites are connected. */
type Draft = { topic: ListTopic; indent: number; needsNames: string[] };

export function readRoadmapList(text: string): RoadmapList {
  const drafts: Draft[] = [];
  const description: string[] = [];
  const problems: ListProblem[] = [];
  let title: string | null = null;
  // The last topic and the ones above it, so a new line can find its parent.
  const open: Draft[] = [];

  for (const [index, raw] of text.split(/\r\n|\r|\n/).entries()) {
    const line = index + 1;
    const content = raw.trim();
    // AI chats put the list in a code block, which starts and ends with ```.
    if (!content || content.startsWith("```")) continue;

    const heading = /^#(?!#)(.*)/.exec(content);
    if (heading) {
      if (title === null) title = heading[1].trim();
      else {
        problems.push({
          line,
          title: `${quote(content)} is a second title`,
          detail: "A list makes one roadmap. Remove the line, or make it a topic.",
        });
      }
      continue;
    }

    const bullet = /^[-*•](?:\s+(.*))?$/.exec(content);
    if (!bullet) {
      if (title !== null && drafts.length === 0) description.push(content);
      else {
        problems.push({
          line,
          title: `Can’t read ${quote(content)}`,
          detail:
            title === null && drafts.length === 0
              ? "Start with the roadmap’s title, such as “# Machine learning”."
              : "Start a topic with a dash and a space, or remove the line.",
        });
      }
      continue;
    }

    const { rest, names, unclosed } = takeNeeds(bullet[1] ?? "");
    const [name, about] = splitOnce(rest);
    let indent = indentOf(raw);
    // A subtopic starts at least two spaces further in than its parent.
    let last = open.at(-1);
    while (last && indent < last.indent + 2) {
      // One extra space is a slip, so it stays on that topic's level.
      if (indent === last.indent + 1) indent = last.indent;
      open.pop();
      last = open.at(-1);
    }
    const topic: ListTopic = {
      ref: drafts.length + 1,
      parentRef: last?.topic.ref ?? null,
      level: open.length + 1,
      line,
      title: name,
      description: about || null,
      needs: [],
    };
    const draft = { topic, indent, needsNames: names };
    drafts.push(draft);
    open.push(draft);

    if (!name) {
      problems.push({
        line,
        title: "A topic has no name",
        detail: "Write a name after the dash, or remove the line.",
      });
    }
    if (unclosed) {
      problems.push({
        line,
        title: `The prerequisites of ${quote(name)} have no end`,
        detail: "Add “)” after the last name.",
      });
    }
    if (topic.level > MAX_LEVELS) {
      const extra = topic.level - MAX_LEVELS;
      problems.push({
        line,
        title: `${quote(name)} is too deep`,
        detail: `It’s on level ${topic.level}, and a roadmap can have three. Move it up ${extra === 1 ? "a level" : `${extra} levels`}, or remove it.`,
      });
    }
  }

  const topics = drafts.map((draft) => draft.topic);
  if (!title && topics.length > 0) {
    problems.push({
      line: 1,
      title: "The roadmap has no title",
      detail: "Write one on the first line, such as “# Machine learning”.",
    });
  }
  problems.push(...connect(drafts), ...findCircles(topics), ...overLimit(topics));

  return {
    title: title ?? "",
    description: description.join("\n") || null,
    topics,
    problems: problems.sort((a, b) => a.line - b.line),
  };
}

/** What `POST /roadmaps/import` expects. Only for a list without problems. */
export function toImport({
  title,
  description,
  topics,
}: RoadmapList): components["schemas"]["RoadmapImport"] {
  return {
    roadmap: { title, description },
    topics: topics.map((topic) => ({
      ref: topic.ref,
      parent_ref: topic.parentRef,
      title: topic.title,
      description: topic.description,
    })),
    dependencies: topics.flatMap((topic) =>
      topic.needs.map((ref) => ({
        prerequisite_ref: ref,
        dependent_ref: topic.ref,
      })),
    ),
  };
}

const quote = (text: string) =>
  `“${text.length > 40 ? `${text.slice(0, 39).trimEnd()}…` : text}”`;

/** A tab counts as two spaces. */
const indentOf = (line: string) =>
  line.replace(/\t/g, "  ").search(/\S/);

/** "Name: text" is a name and a description. "std::vector" is only a name. */
function splitOnce(text: string) {
  const colon = text.search(/:(?=\s|$)/);
  return colon === -1
    ? [text.trim(), ""]
    : [text.slice(0, colon).trim(), text.slice(colon + 1).trim()];
}

/** Takes "(needs: A, B)" out of a topic's text. Names may contain brackets. */
function takeNeeds(text: string) {
  const start = text.search(/\(needs:/i);
  if (start === -1) return { rest: text, names: [], unclosed: false };
  let depth = 0;
  let end = start;
  for (; end < text.length; end++) {
    if (text[end] === "(") depth++;
    if (text[end] === ")" && --depth === 0) break;
  }
  return {
    rest: text.slice(0, start).trimEnd() + text.slice(end + 1),
    names: text
      .slice(start + "(needs:".length, end)
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean),
    unclosed: depth > 0,
  };
}

/** Capital letters and extra spaces do not matter when looking for a name. */
const nameKey = (name: string) => name.toLowerCase().replace(/\s+/g, " ");

/** Turns the names after "needs:" into refs, and returns the ones it can't. */
function connect(drafts: Draft[]) {
  const problems: ListProblem[] = [];
  const topics = drafts.map((draft) => draft.topic);
  const everywhere = new Set(topics.map((topic) => nameKey(topic.title)));
  const groups = new Map<string, ListTopic[]>();
  const groupKey = (topic: ListTopic, name: string) =>
    `${topic.parentRef} ${nameKey(name)}`;
  for (const topic of topics) {
    const key = groupKey(topic, topic.title);
    groups.set(key, [...(groups.get(key) ?? []), topic]);
  }

  for (const { topic, needsNames } of drafts) {
    for (const name of needsNames) {
      const found = groups.get(groupKey(topic, name)) ?? [];
      const report = (what: string, detail: string) =>
        problems.push({
          line: topic.line,
          title: `${topic.title} needs ${what}`,
          detail,
        });
      if (found.length > 1) {
        report(
          quote(name),
          "More than one topic in the same group has that name. Give them different names.",
        );
      } else if (found.length === 0) {
        report(
          quote(name),
          everywhere.has(nameKey(name))
            ? "That topic is in another group. A prerequisite must be in the same group."
            : "No topic in the same group has that name. Check the spelling.",
        );
      } else if (found[0] === topic) {
        report("itself", "Remove the topic from its own prerequisites.");
      } else if (!topic.needs.includes(found[0].ref)) {
        topic.needs.push(found[0].ref);
      }
    }
  }
  return problems;
}

/** Topics that need each other, so none of them could be learned first. */
function findCircles(topics: ListTopic[]) {
  const problems: ListProblem[] = [];
  const byRef = new Map(topics.map((topic) => [topic.ref, topic]));
  const done = new Set<ListTopic>();
  const path: ListTopic[] = [];
  const visit = (topic: ListTopic) => {
    if (done.has(topic)) return;
    const start = path.indexOf(topic);
    if (start !== -1) {
      const circle = path.slice(start);
      problems.push({
        line: Math.min(...circle.map((member) => member.line)),
        title: "Prerequisites in a circle",
        detail: `${[...circle, topic].map((member) => member.title).join(" needs ")}. Remove one of these prerequisites.`,
      });
      return;
    }
    path.push(topic);
    for (const ref of topic.needs) {
      const next = byRef.get(ref);
      if (next) visit(next);
    }
    path.pop();
    done.add(topic);
  };
  topics.forEach(visit);
  return problems;
}

function overLimit(topics: ListTopic[]) {
  const problems: ListProblem[] = [];
  const extraTopic = topics[MAX_TOPICS];
  if (extraTopic) {
    problems.push({
      line: extraTopic.line,
      title: `The list has ${topics.length} topics`,
      detail: `One list can have at most ${MAX_TOPICS}. Add the others to the roadmap later.`,
    });
  }
  let count = 0;
  let extraAt: number | undefined;
  for (const topic of topics) {
    count += topic.needs.length;
    if (count > MAX_PREREQUISITES) extraAt ??= topic.line;
  }
  if (extraAt !== undefined) {
    problems.push({
      line: extraAt,
      title: `The list has ${count.toLocaleString("en")} prerequisites`,
      detail: `One list can have at most ${MAX_PREREQUISITES.toLocaleString("en")}. Add the others to the roadmap later.`,
    });
  }
  return problems;
}
