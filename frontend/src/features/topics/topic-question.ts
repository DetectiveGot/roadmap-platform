import type { Dependency, Topic } from "@/lib/api/topics";
import { linkedTopics } from "@/lib/prerequisites";
import { groupByParent, isLeaf } from "@/lib/topic-tree";

const MAX_DESCRIPTION = 500;
/** Longer addresses are not safe to open everywhere. */
const MAX_ADDRESS = 7_000;
/** How many learned topics to name, from most to fewest. */
const NAMED = [20, 10, 5, 0];

export type QuestionContext = {
  roadmapTitle: string;
  topic: Topic;
  topics: Topic[];
  dependencies: Dependency[];
};

/** Asks an AI chat to teach this topic, with what the app knows about it. */
export function topicQuestion(context: QuestionContext, named = NAMED[0]) {
  const { roadmapTitle, topic, topics, dependencies } = context;
  const group = topics.find(({ id }) => id === topic.parent_id);
  const learned = learnedTitles(topics, topic);
  const next = linkedTopics(topics, dependencies, topic.id).neededFor;

  const about = [
    `I’m learning “${roadmapTitle}”. Teach me “${topic.title}”${group ? `, from the group “${group.title}”` : ""}.`,
  ];
  if (topic.description) {
    about.push(`What it covers: ${shorten(topic.description)}`);
  }
  if (learned.length > 0 && named > 0) {
    const more = learned.length - named;
    about.push(
      `I’ve already learned: ${learned.slice(0, named).join(", ")}${more > 0 ? ` and ${more} more` : ""}`,
    );
  }
  if (next.length > 0) {
    about.push(
      `I’ll need it next for: ${next.map(({ title }) => title).join(", ")}`,
    );
  }

  return `${about.join("\n")}

Start with why it matters for my roadmap. Then explain it simply, step by step, with examples. Tell me what I don’t need to learn yet.
After that, ask me three questions to check that I understand.
At the end, write a short summary in Markdown for my notes, and suggest a few good resources with links.`;
}

/** The address that opens an AI chat with the question. */
export function chatAddress(chat: string, context: QuestionContext) {
  let address = "";
  for (const named of NAMED) {
    address = `${chat}?q=${encodeURIComponent(topicQuestion(context, named))}`;
    if (address.length <= MAX_ADDRESS) break;
  }
  return address;
}

/** Names a whole group once everything in it is learned, to keep this short. */
function learnedTitles(topics: Topic[], asked: Topic) {
  const groups = groupByParent(topics);
  const visit = (topic: Topic): { all: boolean; titles: string[] } => {
    if (isLeaf(topic)) {
      const all =
        topic.status === "completed" || topic.status === "already_known";
      const named = all && topic.id !== asked.id;
      return { all, titles: named ? [topic.title] : [] };
    }
    const inside = (groups.get(topic.id) ?? []).map(visit);
    const all = inside.length > 0 && inside.every((child) => child.all);
    const hasAsked = asked.parent_id === topic.id;
    return {
      all,
      titles:
        all && !hasAsked
          ? [topic.title]
          : inside.flatMap((child) => child.titles),
    };
  };
  return (groups.get(null) ?? []).flatMap((topic) => visit(topic).titles);
}

/** Counts whole characters, so an emoji is never cut in half. */
function shorten(text: string) {
  const characters = [...text];
  return characters.length > MAX_DESCRIPTION
    ? `${characters.slice(0, MAX_DESCRIPTION).join("").trimEnd()}…`
    : text;
}
