import type { Dependency, Topic } from "@/lib/api/topics";
import { isLeaf } from "@/lib/topic-tree";

/** The graph shows one group at a time: the topics that share a parent. */
export type GraphGroup = {
  /** The topic this group is inside. `null` at the top level. */
  parent: Topic | null;
  topics: Topic[];
  /** Only the links between two topics of this group. */
  links: Dependency[];
  selected: Topic | null;
};

/** Why a card stands out: it is selected, or linked to the selected topic. */
export type Mark = "selected" | "prerequisite" | "neededFor";

/** The cards that stand out, by topic. Empty while nothing is selected. */
export function markTopics({ links, selected }: GraphGroup) {
  const marks = new Map<string, Mark>();
  if (!selected) return marks;
  marks.set(selected.id, "selected");
  for (const { prerequisite_id, dependent_id } of links) {
    if (dependent_id === selected.id) marks.set(prerequisite_id, "prerequisite");
    if (prerequisite_id === selected.id) marks.set(dependent_id, "neededFor");
  }
  return marks;
}

/**
 * The group for an address: `?topic=` is a selected topic, `?group=` is the topic
 * whose subtopics to show, and neither is the top level. Returns `null` when the
 * address names a topic that no longer exists.
 */
export function findGroup(
  topics: Topic[],
  links: Dependency[],
  address: { topic: string | null; group: string | null },
): GraphGroup | null {
  const find = (id: string) => topics.find((topic) => topic.id === id);
  const id = address.topic ?? address.group;
  const named = id === null ? null : find(id);
  if (named === undefined) return null;

  // A topic without subtopics has no group of its own, so show where it belongs.
  const selected =
    named && (address.topic !== null || isLeaf(named)) ? named : null;
  const parentId = selected ? selected.parent_id : (named?.id ?? null);

  const members = topics.filter((topic) => topic.parent_id === parentId);
  const ids = new Set(members.map((topic) => topic.id));
  return {
    parent: parentId === null ? null : (find(parentId) ?? null),
    topics: members,
    links: links.filter(
      (link) => ids.has(link.prerequisite_id) && ids.has(link.dependent_id),
    ),
    selected,
  };
}
