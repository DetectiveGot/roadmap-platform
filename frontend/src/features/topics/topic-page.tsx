"use client";

import Link from "next/link";
import { buttonStyles } from "@/components/button";
import { ErrorMessage } from "@/components/message";
import { useRoadmap } from "@/lib/api/roadmaps";
import { useTopics } from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { useIsPhone } from "@/lib/phone";
import { isLeaf } from "@/lib/topic-tree";
import { BlockedCard } from "./blocked-card";
import { Subtopics } from "./subtopics";
import { useTopicActions } from "./topic-actions";
import { TopicNotes } from "./topic-notes";
import { TopicPrerequisites } from "./topic-prerequisites";
import { TopicResources } from "./topic-resources";
import { TopicStatus } from "./topic-status";
import { TopicTabs } from "./topic-tabs";

/** Shown inside `ExplorerFrame`. */
export function TopicPage({
  roadmapId,
  topicId,
}: {
  roadmapId: string;
  topicId: string;
}) {
  const { data: roadmap } = useRoadmap(roadmapId);
  const { data: topics } = useTopics(roadmapId);
  const { deletingId } = useTopicActions();
  const isPhone = useIsPhone();
  if (!roadmap || !topics) return null;

  const topic = topics.find(({ id }) => id === topicId);
  if (!topic) {
    // Just deleted here, and the overview is about to open.
    if (deletingId === topicId) return null;
    return (
      <div className="p-5 md:p-12">
        <ErrorMessage
          title="This topic isn’t available"
          description="It may have been deleted."
        >
          <Link href={`/roadmaps/${roadmapId}`} className={buttonStyles()}>
            Go to the overview
          </Link>
        </ErrorMessage>
      </div>
    );
  }
  const parent = topics.find(({ id }) => id === topic.parent_id);
  /*
   * With enough room, the details get their own column. Otherwise the two column
   * wrappers disappear ("contents"), so "Blocked" can move up below the status.
   */
  return (
    <div className="@container">
      <div className="flex flex-col gap-6 px-5 py-7 md:px-12 md:py-10 @4xl:flex-row @4xl:gap-14">
        <div className="contents @4xl:flex @4xl:min-w-0 @4xl:flex-1 @4xl:flex-col @4xl:gap-8">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1.5 wrap-anywhere md:gap-2">
              <p className="text-sm text-muted">{(parent ?? roadmap).title}</p>
              <h1
                tabIndex={-1}
                className="text-2xl font-semibold outline-none md:text-4xl"
              >
                {topic.title}
              </h1>
              {topic.description && (
                <p className="whitespace-pre-line text-sub">
                  {topic.description}
                </p>
              )}
            </div>
            {/* The key drops an old error when another topic opens. */}
            <TopicStatus key={topic.id} topic={topic} topics={topics} />
          </div>
          <div
            className={cn(
              "order-2 flex flex-col gap-6 @4xl:order-0 @4xl:gap-8",
              isLeaf(topic) && "max-md:hidden",
            )}
          >
            {!isLeaf(topic) && <Subtopics topic={topic} topics={topics} />}
            {/* On phones, notes will be the first tab. */}
            <div className="max-md:hidden">
              {/* The key gives each topic its own editor. */}
              <TopicNotes key={topic.id} topicId={topic.id} />
            </div>
          </div>
        </div>
        <div className="contents @4xl:flex @4xl:w-70 @4xl:shrink-0 @4xl:flex-col @4xl:gap-8">
          {!topic.available && (
            <div className="order-1 @4xl:order-0">
              <BlockedCard topic={topic} topics={topics} />
            </div>
          )}
          <div className="order-3 @4xl:order-0">
            {/* The key closes an open dialog when another topic opens. */}
            <TopicTabs
              key={topic.id}
              asTabs={isPhone}
              parts={[
                {
                  name: "Prerequisites",
                  content: (
                    <TopicPrerequisites topic={topic} topics={topics} inTab={isPhone} />
                  ),
                },
                {
                  name: "Resources",
                  content: <TopicResources topic={topic} inTab={isPhone} />,
                },
              ]}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
