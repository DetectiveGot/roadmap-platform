import type { Dependency, Topic } from "@/lib/api/topics";

/*
 * A link says "learn the prerequisite before the dependent". Links only join
 * topics that share a parent, and may never form a circle.
 */

/** The topics linked to this one, in the backend's order. */
export function linkedTopics(topics: Topic[], links: Dependency[], id: string) {
  const prerequisites = new Set<string>();
  const neededFor = new Set<string>();
  for (const link of links) {
    if (link.dependent_id === id) prerequisites.add(link.prerequisite_id);
    if (link.prerequisite_id === id) neededFor.add(link.dependent_id);
  }
  return {
    prerequisites: topics.filter((topic) => prerequisites.has(topic.id)),
    neededFor: topics.filter((topic) => neededFor.has(topic.id)),
  };
}

/** Every topic that needs this one, directly or through others. */
function dependentsOf(links: Dependency[], id: string) {
  const found = new Set<string>();
  const visit = (current: string) => {
    for (const { prerequisite_id, dependent_id } of links) {
      if (prerequisite_id !== current || found.has(dependent_id)) continue;
      found.add(dependent_id);
      visit(dependent_id);
    }
  };
  visit(id);
  return found;
}

export type PrerequisiteChoice = {
  topic: Topic;
  /** It already needs this topic, so adding it would make a circle. */
  wouldLoop: boolean;
};

/** The topics "Edit prerequisites" can offer, without those already added. */
export function prerequisiteChoices(
  topics: Topic[],
  links: Dependency[],
  { id, parent_id }: Topic,
): PrerequisiteChoice[] {
  const added = new Set(
    linkedTopics(topics, links, id).prerequisites.map((topic) => topic.id),
  );
  const dependents = dependentsOf(links, id);
  return topics
    .filter(
      (topic) =>
        topic.parent_id === parent_id && topic.id !== id && !added.has(topic.id),
    )
    .map((topic) => ({ topic, wouldLoop: dependents.has(topic.id) }));
}
