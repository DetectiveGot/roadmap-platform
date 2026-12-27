"use client";

import Link from "next/link";
import { buttonStyles } from "@/components/button";
import { ErrorMessage } from "@/components/message";
import { useRoadmap } from "@/lib/api/roadmaps";
import { useTopics } from "@/lib/api/topics";
import { useIsPhone } from "@/lib/phone";
import { isLeaf } from "@/lib/topic-tree";
import { BlockedCard } from "./blocked-card";
import { Subtopics } from "./subtopics";
import { useTopicActions } from "./topic-actions";
import { TopicNotes } from "./topic-notes";
import { TopicPrerequisites } from "./topic-prerequisites";
import { TopicResources } from "./topic-resources";
import { TopicStatus } from "./topic-status";
import { TopicTab, TopicTabList, TopicTabs } from "./topic-tabs";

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
      {/* The key gives each topic its own tab, editor and dialogs. */}
      <TopicTabs
        key={topic.id}
        asTabs={isPhone}
        className="flex flex-col gap-6 px-5 py-7 md:px-12 md:py-10 @4xl:flex-row @4xl:gap-14"
      >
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
            <TopicStatus topic={topic} topics={topics} />
          </div>
          <div className="order-2 flex flex-col gap-6 @4xl:order-0 @4xl:gap-8">
            {!isLeaf(topic) && <Subtopics topic={topic} topics={topics} />}
            <TopicTabList />
            <TopicTab name="Notes">
              <TopicNotes topic={topic} />
            </TopicTab>
          </div>
        </div>
        <div className="contents @4xl:flex @4xl:w-70 @4xl:shrink-0 @4xl:flex-col @4xl:gap-8">
          {!topic.available && (
            <div className="order-1 @4xl:order-0">
              <BlockedCard topic={topic} topics={topics} />
            </div>
          )}
          <div className="order-3 flex flex-col gap-6 @4xl:order-0 @4xl:gap-8">
            <TopicTab name="Prerequisites">
              <TopicPrerequisites topic={topic} topics={topics} inTab={isPhone} />
            </TopicTab>
            <TopicTab name="Resources">
              <TopicResources topic={topic} inTab={isPhone} />
            </TopicTab>
          </div>
        </div>
      </TopicTabs>
    </div>
  );
}
