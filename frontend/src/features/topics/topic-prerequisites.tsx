import { useState } from "react";
import { type Topic, useDependencies } from "@/lib/api/topics";
import { linkedTopics } from "@/lib/prerequisites";
import {
  DetailsSection,
  LoadingLines,
  textActionStyles,
} from "./details-section";
import { EditPrerequisitesDialog } from "./edit-prerequisites";
import { hasIcons, TopicLink } from "./topic-link";

/** What this topic needs, and which topics need it. */
export function TopicPrerequisites({
  topic,
  topics,
}: {
  topic: Topic;
  topics: Topic[];
}) {
  const [editing, setEditing] = useState(false);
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
      <DetailsSection
        title="Prerequisites"
        action={
          links && (
            <button
              type="button"
              aria-label="Edit prerequisites"
              onClick={() => setEditing(true)}
              className="h-11 cursor-pointer rounded-md px-2 text-sm font-semibold text-link md:h-8"
            >
              Edit
            </button>
          )
        }
      >
        <TopicList
          topics={linked?.prerequisites}
          // A topic without its own can still be blocked by its parent's.
          whenEmpty={topic.available ? "None. You can start here." : "None yet"}
        />
      </DetailsSection>
      <DetailsSection title="Needed for">
        <TopicList topics={linked?.neededFor} whenEmpty="None yet" />
      </DetailsSection>
      {editing && links && (
        <EditPrerequisitesDialog
          topic={topic}
          topics={topics}
          links={links}
          onClose={() => setEditing(false)}
        />
      )}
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
