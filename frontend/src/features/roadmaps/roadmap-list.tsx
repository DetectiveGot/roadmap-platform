"use client";

import Link from "next/link";
import { Button, buttonStyles } from "@/components/button";
import { ErrorMessage } from "@/components/message";
import { ProgressBar } from "@/components/progress-bar";
import { errorMessage } from "@/lib/api/errors";
import { type Roadmap, useRoadmaps } from "@/lib/api/roadmaps";
import { cn } from "@/lib/cn";
import { formatDay, formatPercent } from "@/lib/format";

export function RoadmapList() {
  const { data: roadmaps, error, refetch } = useRoadmaps();

  // Checked first, so a failed reload keeps showing the list we already have.
  if (roadmaps) {
    const [latest, ...others] = roadmaps;
    if (!latest) return <NoRoadmaps />;
    return (
      <>
        <LatestRoadmap roadmap={latest} />
        {others.length > 0 && (
          <ul className="divide-y divide-line rounded-xl border border-outline bg-panel px-5 py-1 sm:px-8 sm:py-2">
            {others.map((roadmap) => (
              <RoadmapRow key={roadmap.id} roadmap={roadmap} />
            ))}
          </ul>
        )}
      </>
    );
  }
  if (error) {
    return (
      <ErrorMessage
        title="Your roadmaps didn’t load"
        description={errorMessage(error)}
      >
        <Button onClick={() => refetch()}>Try again</Button>
      </ErrorMessage>
    );
  }
  return <LoadingRoadmaps />;
}

function LatestRoadmap({ roadmap }: { roadmap: Roadmap }) {
  return (
    <section
      aria-labelledby="latest-roadmap"
      className="flex flex-col gap-4 rounded-xl border border-outline bg-panel p-5 sm:gap-6 sm:p-8"
    >
      <div className="flex flex-col gap-1 wrap-anywhere sm:gap-2">
        <p className="text-sm text-muted">
          Active{" "}
          <time dateTime={roadmap.updated_at}>
            {formatDay(roadmap.updated_at)}
          </time>
        </p>
        <h2 id="latest-roadmap" className="text-xl font-semibold sm:text-3xl">
          {roadmap.title}
        </h2>
        {roadmap.description && (
          <p className="line-clamp-3 text-sub">{roadmap.description}</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-4 sm:gap-x-4">
        <ProgressBar progress={roadmap.progress} className="flex-1" />
        <p className="font-semibold sm:text-xl">
          {formatPercent(roadmap.progress)}
          <span className="sr-only"> learned</span>
        </p>
        <Link
          href={`/roadmaps/${roadmap.id}`}
          className={cn(
            buttonStyles({ variant: "secondary" }),
            "h-12 w-full sm:h-10 sm:w-auto",
          )}
        >
          Open roadmap
        </Link>
      </div>
    </section>
  );
}

function RoadmapRow({ roadmap }: { roadmap: Roadmap }) {
  return (
    <li className="relative grid grid-cols-[1fr_5.5rem] items-center gap-x-3 gap-y-2 py-4 sm:grid-cols-[1fr_10rem_2.75rem_5.5rem] sm:gap-x-6 sm:py-5">
      <div className="min-w-0">
        {/* The link covers the whole row, so all of it can be clicked. */}
        <Link
          href={`/roadmaps/${roadmap.id}`}
          className="line-clamp-2 font-semibold wrap-anywhere after:absolute after:inset-0"
        >
          {roadmap.title}
        </Link>
        {roadmap.description && (
          <p className="mt-1 truncate text-sm text-sub">
            {roadmap.description}
          </p>
        )}
      </div>
      <p className="self-start pt-0.5 text-right text-sm text-muted sm:order-last sm:self-auto sm:pt-0">
        <span className="sr-only">Active </span>
        <time dateTime={roadmap.updated_at} className="first-letter:uppercase">
          {formatDay(roadmap.updated_at)}
        </time>
      </p>
      <ProgressBar progress={roadmap.progress} className="sm:h-1.5" />
      <p className="text-right text-sm font-medium">
        {formatPercent(roadmap.progress)}
        <span className="sr-only"> learned</span>
      </p>
    </li>
  );
}

function NoRoadmaps() {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-outline bg-panel px-5 py-14 text-center sm:px-6 sm:py-18">
      <h2 className="text-xl font-semibold">Create your first roadmap</h2>
      <p className="text-sub">
        Give it a title, then add the topics you want to learn.
      </p>
      {/* Step 5 adds the Create roadmap button here. */}
    </div>
  );
}

function LoadingRoadmaps() {
  return (
    <>
      <div className="flex flex-col gap-4 rounded-xl border border-outline bg-panel p-5 sm:p-8">
        <p role="status" className="text-sm text-muted">
          Loading your roadmaps…
        </p>
        <div className="h-7 w-3/5 rounded-md bg-raised sm:w-65" />
        <div className="h-4 w-11/12 rounded-md bg-raised sm:w-120" />
        <div className="h-2 rounded-sm bg-raised sm:w-148" />
      </div>
      <div className="flex flex-col gap-7 rounded-xl border border-outline bg-panel px-5 py-6 sm:gap-8 sm:px-8 sm:py-7">
        {["w-55", "w-40", "w-48"].map((width) => (
          <div key={width} className="flex items-center justify-between">
            <div className={cn("h-4.5 rounded-md bg-raised", width)} />
            <div className="hidden h-2 w-60 rounded-sm bg-raised sm:block" />
          </div>
        ))}
      </div>
    </>
  );
}
