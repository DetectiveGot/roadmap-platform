import type { LearningStatus, Topic } from "@/lib/api/topics";

/*
 * The backend sends topics as a flat list. These functions work out what the
 * screens need from it. Percentages and `available` always come from the backend.
 */

/** Topics by parent, in the backend's order. Top-level topics are under `null`. */
export function groupByParent(topics: Topic[]) {
  const groups = new Map<string | null, Topic[]>();
  for (const topic of topics) {
    const group = groups.get(topic.parent_id);
    if (group) group.push(topic);
    else groups.set(topic.parent_id, [topic]);
  }
  return groups;
}

/** The topics above this one, closest first. */
export function ancestorsOf(topics: Topic[], id: string) {
  const byId = new Map(topics.map((topic) => [topic.id, topic]));
  const ancestors: Topic[] = [];
  let topic = byId.get(id);
  while (topic?.parent_id) {
    topic = byId.get(topic.parent_id);
    if (topic) ancestors.push(topic);
  }
  return ancestors;
}

/** Only a topic without subtopics has its own status. */
export function isLeaf(
  topic: Topic,
): topic is Topic & { status: LearningStatus } {
  return topic.status !== null;
}

/** The order of the explorer with every branch open. */
function inTreeOrder(topics: Topic[]) {
  const groups = groupByParent(topics);
  const visit = (parent: string | null): Topic[] =>
    (groups.get(parent) ?? []).flatMap((topic) => [topic, ...visit(topic.id)]);
  return visit(null);
}

export function countStatuses(topics: Topic[]) {
  const counts: Record<LearningStatus, number> = {
    completed: 0,
    already_known: 0,
    in_progress: 0,
    skipped: 0,
    not_started: 0,
  };
  for (const topic of topics) if (isLeaf(topic)) counts[topic.status]++;
  return counts;
}

/** What to study now: in progress first, then not started. */
export function readyToStudy(topics: Topic[]) {
  const available = inTreeOrder(topics)
    .filter(isLeaf)
    .filter((topic) => topic.available);
  return [
    ...available.filter((topic) => topic.status === "in_progress"),
    ...available.filter((topic) => topic.status === "not_started"),
  ];
}

/**
 * The highest blocked topic of each branch. Everything inside it is blocked too,
 * so listing that would only repeat it. Branches with nothing left to study are
 * left out.
 */
export function blockedTopics(topics: Topic[]) {
  const unfinished = new Set<string>();
  const byId = new Map(topics.map((topic) => [topic.id, topic]));
  for (const topic of topics) {
    if (topic.status !== "in_progress" && topic.status !== "not_started") {
      continue;
    }
    let current: Topic | undefined = topic;
    while (current) {
      unfinished.add(current.id);
      current = current.parent_id ? byId.get(current.parent_id) : undefined;
    }
  }
  return inTreeOrder(topics).filter((topic) => {
    const parent = topic.parent_id ? byId.get(topic.parent_id) : undefined;
    return (
      !topic.available && unfinished.has(topic.id) && (parent?.available ?? true)
    );
  });
}

/**
 * The statuses inside each top-level topic, for the progress blocks. Top-level
 * topics without subtopics share a group when they are next to each other.
 */
export function statusesByGroup(topics: Topic[]) {
  const groups: LearningStatus[][] = [];
  let previousWasLeaf = false;
  for (const topic of inTreeOrder(topics)) {
    if (topic.parent_id === null) {
      if (!(isLeaf(topic) && previousWasLeaf)) groups.push([]);
      previousWasLeaf = isLeaf(topic);
    }
    if (isLeaf(topic)) groups.at(-1)?.push(topic.status);
  }
  return groups;
}

/** A roadmap has at most this many levels of topics. */
const MAX_LEVELS = 3;

export function canHaveSubtopics(topics: Topic[], id: string) {
  return ancestorsOf(topics, id).length + 1 < MAX_LEVELS;
}

/** Everything below this topic, on every level. */
export function descendantsOf(topics: Topic[], id: string) {
  const groups = groupByParent(topics);
  const below = (parent: string): Topic[] =>
    (groups.get(parent) ?? []).flatMap((topic) => [topic, ...below(topic.id)]);
  return below(id);
}

export type Destination = {
  /** `null` is the top level of the roadmap. */
  id: string | null;
  title: string;
  /** 0 for the top level and the topics on it. */
  depth: number;
  problem: "current" | "too-deep" | null;
};

/**
 * Every place in the roadmap for "Move to…", in the explorer's order. The topic
 * itself and everything inside it are left out.
 */
export function destinationsFor(topics: Topic[], moved: Topic): Destination[] {
  const groups = groupByParent(topics);
  const levelsOf = (id: string): number =>
    1 + Math.max(0, ...(groups.get(id) ?? []).map((topic) => levelsOf(topic.id)));
  const levels = levelsOf(moved.id);

  /** `level` counts from 1. The top level itself is 0. */
  const problemAt = (id: string | null, level: number) =>
    id === moved.parent_id
      ? "current"
      : level + levels > MAX_LEVELS
        ? "too-deep"
        : null;
  const visit = (parent: string | null, level: number): Destination[] =>
    (groups.get(parent) ?? [])
      .filter(({ id }) => id !== moved.id)
      .flatMap(({ id, title }) => [
        { id, title, depth: level - 1, problem: problemAt(id, level) },
        ...visit(id, level + 1),
      ]);
  return [
    { id: null, title: "Top level", depth: 0, problem: problemAt(null, 0) },
    ...visit(null, 1),
  ];
}

/** The other topics whose status changes when this topic moves. */
export function effectsOfMove(
  topics: Topic[],
  moved: Topic,
  parentId: string | null,
) {
  const parent = topics.find(({ id }) => id === parentId);
  return {
    /** It has no subtopics yet, so it loses its own status. */
    newParent: parent && isLeaf(parent) ? parent : undefined,
    /** Its last subtopic leaves, so it becomes "Not started". */
    emptied:
      parentId === moved.parent_id ? undefined : parentLeftEmpty(topics, moved),
  };
}

/** The parent, if this is its only subtopic. */
export function parentLeftEmpty(topics: Topic[], removed: Topic) {
  const siblings = topics.filter(
    ({ parent_id }) => parent_id === removed.parent_id,
  );
  return siblings.length === 1
    ? topics.find(({ id }) => id === removed.parent_id)
    : undefined;
}
