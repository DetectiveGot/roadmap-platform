"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useMemo, useRef } from "react";
import { OutdatedNotice, RoadmapErrorPage } from "@/components/roadmap-error";
import { ViewSwitch } from "@/components/view-switch";
import { isMissing } from "@/lib/api/errors";
import { useRoadmap } from "@/lib/api/roadmaps";
import {
  type LearningStatus,
  type Topic,
  useDependencies,
  useTopics,
} from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { useIsPhone } from "@/lib/phone";
import { ancestorsOf, isLeaf } from "@/lib/topic-tree";
import { BlockedGroup } from "./blocked-group";
import { GraphCanvas } from "./graph-canvas";
import { findGroup } from "./graph-group";
import { EmptyGraph, LoadingGraph, MissingTopic } from "./graph-messages";
import { FocusRequest, LevelLink } from "./level-link";
import { PhoneHeading } from "./phone-heading";
import { cardButtonId } from "./topic-card";
import { DetailsPanel, DetailsScreen } from "./topic-details";
import { useMismatch } from "./use-mismatch";
import { type GraphAddress, useSelection } from "./use-selection";

/** The whole graph page. The graph fills the screen, with the bars on top. */
export function GraphFrame({
  roadmapId,
  address,
  topBar,
  accountMenu,
  topicsButton,
  addTopicButton,
  renderStatusMenu,
  renderBlockedCard,
}: {
  roadmapId: string;
  /** What comes after "?" in the address. */
  address: GraphAddress;
  topBar: ReactNode;
  // Accounts and topics are other features, so the page puts these in.
  accountMenu: ReactNode;
  /** Opens the list of topics on phones. */
  topicsButton: ReactNode;
  addTopicButton: ReactNode;
  renderStatusMenu: (topic: Topic & { status: LearningStatus }) => ReactNode;
  renderBlockedCard: (topic: Topic, topics: Topic[]) => ReactNode;
}) {
  const isPhone = useIsPhone();
  const focusRequest = useRef<string | null>(null);
  const { select, close } = useSelection(roadmapId, isPhone);
  const roadmap = useRoadmap(roadmapId);
  const topics = useTopics(roadmapId);
  const links = useDependencies(roadmapId);

  const { topic, group: level } = address;
  // The same object until something changes, so the cards are not drawn again.
  const group = useMemo(
    () =>
      topics.data && links.data
        ? findGroup(topics.data, links.data, { topic, group: level })
        : null,
    [topics.data, links.data, topic, level],
  );

  const mismatched = useMismatch(topics.data, links.data, () =>
    Promise.all([topics.refetch(), links.refetch()]),
  );

  const failed = [roadmap, topics, links].filter(({ error }) => error);
  const loaded = roadmap.data && topics.data && links.data;
  const error = failed[0]?.error;
  const outdated = mismatched ? [topics, links] : failed;
  const retry = () => outdated.forEach((query) => void query.refetch());

  // A roadmap that is certainly gone also replaces the old data.
  const missing = failed.find((query) => isMissing(query.error));
  if (missing || (error && !loaded)) {
    return (
      <RoadmapErrorPage
        topBar={topBar}
        error={missing?.error ?? error}
        onRetry={retry}
      />
    );
  }

  const viewSwitch = (
    <ViewSwitch
      current="graph"
      roadmapId={roadmapId}
      selectedId={group?.selected?.id ?? group?.parent?.id}
    />
  );

  function content() {
    if (!loaded) return <LoadingGraph />;
    if (!group) return <MissingTopic roadmapId={roadmapId} />;
    if (group.topics.length === 0) {
      return <EmptyGraph addTopicButton={addTopicButton} />;
    }
    return (
      <GraphCanvas
        // Each group opens at its own start.
        key={group.parent?.id ?? "top"}
        roadmapId={roadmapId}
        group={group}
        topics={topics.data ?? []}
        onSelect={select}
      />
    );
  }

  const parents = group?.parent
    ? [...ancestorsOf(topics.data ?? [], group.parent.id), group.parent]
    : [];

  const levels = [
    { id: null, title: roadmap.data?.title ?? "" },
    ...parents.map(({ id, title }) => ({ id, title })),
  ];
  // On phones this message is part of the heading.
  const blockedParent =
    !isPhone && group?.parent?.available === false ? group.parent : null;

  function details() {
    const topic = group?.selected;
    if (!topic || !topics.data || !links.data) return null;
    // After closing them on a phone, the topic stays marked in the graph.
    if (isPhone && address.details !== "open") return null;
    const Details = isPhone ? DetailsScreen : DetailsPanel;
    return (
      <Details
        // Each topic starts at the top, without the last one's messages.
        key={topic.id}
        topic={topic}
        topics={topics.data}
        links={links.data}
        statusMenu={isLeaf(topic) ? renderStatusMenu(topic) : null}
        blockedCard={
          topic.available ? null : renderBlockedCard(topic, topics.data)
        }
        onClose={() => {
          close(topic.id, topic.parent_id);
          // The Close button disappears, so continue at the topic's card.
          if (!isPhone) document.getElementById(cardButtonId(topic.id))?.focus();
        }}
      />
    );
  }

  const page = (
    <div className="relative flex h-dvh min-w-0 flex-1 flex-col">
      {isPhone ? (
        <>
          {topBar}
          <div className="flex h-15 shrink-0 items-center justify-between gap-4 px-3.5 pb-2">
            {topicsButton}
            {viewSwitch}
          </div>
        </>
      ) : (
        // Between the bars, the graph can still be dragged.
        <div className="pointer-events-none absolute inset-x-4 top-4 z-10 flex items-center justify-between gap-4 *:pointer-events-auto">
          <Location
            roadmapId={roadmapId}
            levels={levels}
          />
          <div className="flex shrink-0 items-center gap-2.5">
            {viewSwitch}
            {accountMenu}
          </div>
        </div>
      )}
      {blockedParent && (
        <div className="absolute top-19 left-4 z-10 max-w-160 pr-4">
          <BlockedGroup roadmapId={roadmapId} parentId={blockedParent.id} />
        </div>
      )}
      {/* Always present, because screen readers only announce changes inside it. */}
      <div role="status" className="contents">
        {loaded && (error || mismatched) && (
          <div
            className={cn(
              "max-md:px-3.5 max-md:pb-3 md:absolute md:inset-x-4 md:z-10 md:mx-auto md:max-w-130",
              blockedParent ? "md:top-32" : "md:top-20",
            )}
          >
            <OutdatedNotice
              error={error}
              isRetrying={outdated.some(({ isFetching }) => isFetching)}
              onRetry={retry}
            />
          </div>
        )}
      </div>
      {isPhone && loaded && group && group.topics.length > 0 && (
        <PhoneHeading
          roadmapId={roadmapId}
          group={group}
          title={levels.at(-1)?.title ?? ""}
          levelAbove={levels.at(-2) ?? null}
        />
      )}
      <main className="min-h-0 flex-1">
        <h1 className="sr-only">
          {roadmap.data ? `Graph of ${roadmap.data.title}` : "Graph"}
        </h1>
        {content()}
      </main>
    </div>
  );
  return (
    <FocusRequest value={focusRequest}>
      <div className="flex h-dvh">
        {page}
        {details()}
      </div>
    </FocusRequest>
  );
}

/** Which roadmap and level this is, with a link to each level above it. */
function Location({
  roadmapId,
  levels,
}: {
  roadmapId: string;
  /** From the top level, whose ID is `null`, to the one on the screen. */
  levels: { id: string | null; title: string }[];
}) {
  return (
    <nav
      aria-label="Levels"
      className="flex h-12 min-w-0 items-center gap-2.5 rounded-lg border border-outline bg-panel px-4 text-sm"
    >
      <Link href="/roadmaps" className="text-lg font-semibold text-brand">
        Roadmap
      </Link>
      {levels.map(
        ({ id, title }, index) =>
          title && (
            <span
              key={id}
              className="flex min-w-0 items-center gap-2.5 font-medium"
            >
              <ChevronRight aria-hidden className="size-3 shrink-0 text-muted" />
              {index === levels.length - 1 ? (
                <span aria-current="page" className="truncate font-semibold">
                  {title}
                </span>
              ) : (
                <LevelLink
                  roadmapId={roadmapId}
                  groupId={id}
                  className="truncate py-2 text-sub hover:text-fg"
                >
                  {title}
                </LevelLink>
              )}
            </span>
          ),
      )}
    </nav>
  );
}
