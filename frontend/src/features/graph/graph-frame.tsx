"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useMemo } from "react";
import { OutdatedNotice, RoadmapErrorPage } from "@/components/roadmap-error";
import { ViewSwitch } from "@/components/view-switch";
import { isMissing } from "@/lib/api/errors";
import { useRoadmap } from "@/lib/api/roadmaps";
import { useDependencies, useTopics } from "@/lib/api/topics";
import { useIsPhone } from "@/lib/phone";
import { ancestorsOf } from "@/lib/topic-tree";
import { GraphCanvas } from "./graph-canvas";
import { findGroup } from "./graph-group";
import { EmptyGraph, LoadingGraph, MissingTopic } from "./graph-messages";

/** The whole graph page. The graph fills the screen, with the bars on top. */
export function GraphFrame({
  roadmapId,
  address,
  topBar,
  accountMenu,
  addTopicButton,
}: {
  roadmapId: string;
  /** `?topic=` and `?group=`. */
  address: { topic: string | null; group: string | null };
  topBar: ReactNode;
  // Accounts and topics are other features, so the page puts these in.
  accountMenu: ReactNode;
  addTopicButton: ReactNode;
}) {
  const isPhone = useIsPhone();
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

  const failed = [roadmap, topics, links].filter(({ error }) => error);
  const loaded = roadmap.data && topics.data && links.data;
  const error = failed[0]?.error;
  const retry = () => failed.forEach((query) => void query.refetch());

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
      />
    );
  }

  const parents = group?.parent
    ? [...ancestorsOf(topics.data ?? [], group.parent.id), group.parent]
    : [];
  return (
    <div className="relative flex h-dvh flex-col">
      {isPhone ? (
        <>
          {topBar}
          <div className="flex h-15 shrink-0 items-center justify-end px-3.5 pb-2">
            {viewSwitch}
          </div>
        </>
      ) : (
        // Between the bars, the graph can still be dragged.
        <div className="pointer-events-none absolute inset-x-4 top-4 z-10 flex items-center justify-between gap-4 *:pointer-events-auto">
          <Location
            names={[roadmap.data?.title, ...parents.map(({ title }) => title)]}
          />
          <div className="flex shrink-0 items-center gap-2.5">
            {viewSwitch}
            {accountMenu}
          </div>
        </div>
      )}
      {/* Always present, because screen readers only announce changes inside it. */}
      <div role="status" className="contents">
        {loaded && error && (
          <div className="absolute inset-x-4 top-32 z-10 mx-auto max-w-130 md:top-20">
            <OutdatedNotice
              error={error}
              isRetrying={failed.some(({ isFetching }) => isFetching)}
              onRetry={retry}
            />
          </div>
        )}
      </div>
      <main className="min-h-0 flex-1">
        <h1 className="sr-only">
          {roadmap.data ? `Graph of ${roadmap.data.title}` : "Graph"}
        </h1>
        {content()}
      </main>
    </div>
  );
}

/** Which roadmap and level this is. The names become links in a later part. */
function Location({ names }: { names: (string | undefined)[] }) {
  return (
    <div className="flex h-12 min-w-0 items-center gap-2.5 rounded-lg border border-outline bg-panel px-4 text-sm">
      <Link href="/" className="text-lg font-semibold text-brand">
        Roadmap
      </Link>
      {names.map(
        (name, index) =>
          name && (
            <span
              key={index}
              className="flex min-w-0 items-center gap-2.5 font-medium last:font-semibold"
            >
              <ChevronRight aria-hidden className="size-3 shrink-0 text-muted" />
              <span className="truncate">{name}</span>
            </span>
          ),
      )}
    </div>
  );
}
