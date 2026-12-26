import { type Topic, useDependencies } from "@/lib/api/topics";
import { linkedTopics } from "@/lib/prerequisites";
import {
  DetailsSection,
  LoadingLines,
  textActionStyles,
} from "./details-section";
import { hasIcons, TopicLink } from "./topic-link";

/** What this topic needs, and which topics need it. */
export function TopicPrerequisites({
  topic,
  topics,
}: {
  topic: Topic;
  topics: Topic[];
}) {
  const { data: links, error, refetch } = useDependencies(topic.roadmap_id);
  if (error && !links) {
    return (
      <DetailsSection title="Prerequisites">
        <p className="text-sm text-sub">Prerequisites didn’t load.</p>
        <button type="button" className={textActionStyles} onClick={() => refetch()}>
          Try again
        </button>
      </DetailsSection>
    );
  }
  const linked = links && linkedTopics(topics, links, topic.id);
  return (
    <>
      <DetailsSection title="Prerequisites">
        <TopicList
          topics={linked?.prerequisites}
          // A topic without its own can still be blocked by its parent's.
          whenEmpty={topic.available ? "None. You can start here." : "None yet"}
        />
      </DetailsSection>
      <DetailsSection title="Needed for">
        <TopicList topics={linked?.neededFor} whenEmpty="None yet" />
      </DetailsSection>
    </>
  );
}

function TopicList({
  topics,
  whenEmpty,
}: {
  topics: Topic[] | undefined;
  whenEmpty: string;
}) {
  if (!topics) return <LoadingLines label="Loading…" />;
  if (topics.length === 0) return <p className="text-sm text-sub">{whenEmpty}</p>;
  return (
    <ul>
      {topics.map((topic) => (
        <TopicLink
          key={topic.id}
          roadmapId={topic.roadmap_id}
          topic={topic}
          indent={hasIcons(topics)}
        />
      ))}
    </ul>
  );
}
