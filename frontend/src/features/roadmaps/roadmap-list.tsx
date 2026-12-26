"use client";

import { Ellipsis } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, buttonStyles } from "@/components/button";
import { Confirmation } from "@/components/confirmation";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/menu";
import { ErrorMessage, Notice } from "@/components/message";
import { ProgressBar } from "@/components/progress-bar";
import { errorMessage, isUnconfirmed } from "@/lib/api/errors";
import { type Roadmap, useRoadmaps } from "@/lib/api/roadmaps";
import { cn } from "@/lib/cn";
import { formatDay, formatPercent } from "@/lib/format";
import {
  CreateRoadmapDialog,
  DeleteRoadmapDialog,
  EditRoadmapDialog,
  NO_TEXT,
} from "./roadmap-dialogs";

type OpenDialog =
  | { type: "create" }
  | { type: "edit"; roadmap: Roadmap }
  | { type: "delete"; roadmap: Roadmap };

const CONFIRMATION_MS = 5_000;

/** The whole My roadmaps screen. */
export function RoadmapList() {
  const { data: roadmaps, error, isFetching, refetch } = useRoadmaps();
  // Dialogs live here and not in a row, because reloading can move the row.
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [draft, setDraft] = useState(NO_TEXT);
  const [deleted, setDeleted] = useState<Roadmap | null>(null);

  useEffect(() => {
    if (!deleted) return;
    const timer = setTimeout(() => setDeleted(null), CONFIRMATION_MS);
    return () => clearTimeout(timer);
  }, [deleted]);

  const openCreate = () => setDialog({ type: "create" });
  const close = () => setDialog(null);

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1
          tabIndex={-1}
          className="text-2xl font-semibold outline-none sm:text-4xl"
        >
          My roadmaps
        </h1>
        {roadmaps && roadmaps.length > 0 && (
          <Button
            aria-label="Create roadmap"
            className="h-12 sm:h-10"
            onClick={openCreate}
          >
            Create <span className="-ml-1 max-sm:hidden">roadmap</span>
          </Button>
        )}
      </div>

      {/* Always present, because screen readers only announce changes inside it. */}
      <div role="status" className="contents">
        {roadmaps && error && (
          <Notice
            role="none"
            title="This list may be out of date"
            description={
              isUnconfirmed(error)
                ? "Check your connection, then try again."
                : errorMessage(error)
            }
            className="items-center border border-outline bg-panel"
          >
            <Button
              variant="secondary"
              className="h-11 sm:h-10"
              disabled={isFetching}
              onClick={() => refetch()}
            >
              Try again
            </Button>
          </Notice>
        )}
      </div>

      {roadmaps ? (
        <Roadmaps
          roadmaps={roadmaps}
          onCreate={openCreate}
          onEdit={(roadmap) => setDialog({ type: "edit", roadmap })}
          onDelete={(roadmap) => setDialog({ type: "delete", roadmap })}
        />
      ) : error ? (
        <ErrorMessage
          title="Your roadmaps didn’t load"
          description={errorMessage(error)}
        >
          <Button onClick={() => refetch()}>Try again</Button>
        </ErrorMessage>
      ) : (
        <LoadingRoadmaps />
      )}

      {dialog?.type === "create" && (
        <CreateRoadmapDialog
          initial={draft}
          onClose={(keep) => {
            setDraft(keep);
            close();
            // They left to look for the roadmap, so show the newest list.
            if (keep !== NO_TEXT) void refetch();
          }}
        />
      )}
      {dialog?.type === "edit" && (
        <EditRoadmapDialog roadmap={dialog.roadmap} onClose={close} />
      )}
      {dialog?.type === "delete" && (
        <DeleteRoadmapDialog
          roadmap={dialog.roadmap}
          onClose={close}
          onDeleted={() => {
            setDeleted(dialog.roadmap);
            close();
          }}
        />
      )}
      <Confirmation text={deleted && `${deleted.title} deleted`} />
    </>
  );
}

type Actions = {
  onEdit: (roadmap: Roadmap) => void;
  onDelete: (roadmap: Roadmap) => void;
};

function Roadmaps({
  roadmaps: [latest, ...others],
  onCreate,
  ...actions
}: { roadmaps: Roadmap[]; onCreate: () => void } & Actions) {
  if (!latest) return <NoRoadmaps onCreate={onCreate} />;
  return (
    <>
      <LatestRoadmap key={latest.id} roadmap={latest} {...actions} />
      {others.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-outline bg-panel px-5 py-1 sm:px-8 sm:py-2">
          {others.map((roadmap) => (
            <RoadmapRow key={roadmap.id} roadmap={roadmap} {...actions} />
          ))}
        </ul>
      )}
    </>
  );
}

function RoadmapMenu({
  roadmap,
  className,
  onEdit,
  onDelete,
}: { roadmap: Roadmap; className?: string } & Actions) {
  const chosen = useRef<((roadmap: Roadmap) => void) | null>(null);
  return (
    <Menu>
      {/* The negative margin keeps the large tap area from taking up space. */}
      <MenuTrigger
        aria-label={`Actions for ${roadmap.title}`}
        className={cn(
          "relative -m-3 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md -outline-offset-4",
          className,
        )}
      >
        <Ellipsis aria-hidden className="size-5 sm:size-4" />
      </MenuTrigger>
      <MenuContent
        className="sm:w-70"
        onClosed={() => {
          chosen.current?.(roadmap);
          chosen.current = null;
        }}
      >
        <MenuItem onSelect={() => (chosen.current = onEdit)}>
          Edit roadmap
        </MenuItem>
        <MenuItem
          className="text-danger"
          onSelect={() => (chosen.current = onDelete)}
        >
          Delete roadmap
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

function LatestRoadmap({
  roadmap,
  ...actions
}: { roadmap: Roadmap } & Actions) {
  return (
    <section
      aria-labelledby="latest-roadmap"
      className="flex flex-col gap-4 rounded-xl border border-outline bg-panel p-5 sm:gap-6 sm:p-8"
    >
      <div className="relative flex flex-col gap-1 wrap-anywhere sm:gap-2 sm:pr-12">
        <RoadmapMenu
          roadmap={roadmap}
          className="absolute top-0 right-0"
          {...actions}
        />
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

/*
 * On phones: title, date and menu, then the description, then the progress. On
 * wider screens these are columns, with the description under the title.
 */
function RoadmapRow({
  roadmap,
  ...actions
}: { roadmap: Roadmap } & Actions) {
  return (
    <li className="relative grid grid-cols-[1fr_auto_auto] items-center gap-x-3 gap-y-2 py-4 sm:grid-cols-[1fr_10rem_2.75rem_5.5rem_auto] sm:gap-x-6 sm:gap-y-1 sm:py-5">
      {/* The link covers the whole row, so all of it can be clicked. */}
      <Link
        href={`/roadmaps/${roadmap.id}`}
        className={cn(
          "line-clamp-2 font-semibold wrap-anywhere after:absolute after:inset-0",
          !roadmap.description && "sm:row-span-2",
        )}
      >
        {roadmap.title}
      </Link>
      {roadmap.description && (
        <p className="col-span-full row-start-2 truncate text-sm text-sub sm:col-span-1">
          {roadmap.description}
        </p>
      )}
      <div className="col-span-full row-start-3 flex items-center gap-3 sm:contents">
        <ProgressBar
          progress={roadmap.progress}
          className="flex-1 sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:h-1.5"
        />
        <p className="text-right text-sm font-medium sm:col-start-3 sm:row-span-2 sm:row-start-1">
          {formatPercent(roadmap.progress)}
          <span className="sr-only"> learned</span>
        </p>
      </div>
      <p className="col-start-2 row-start-1 text-right text-sm text-muted sm:col-start-4 sm:row-span-2">
        <span className="sr-only">Active </span>
        <time
          dateTime={roadmap.updated_at}
          className="inline-block first-letter:uppercase"
        >
          {formatDay(roadmap.updated_at)}
        </time>
      </p>
      <RoadmapMenu
        roadmap={roadmap}
        className="col-start-3 row-start-1 sm:col-start-5 sm:row-span-2"
        {...actions}
      />
    </li>
  );
}

function NoRoadmaps({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-outline bg-panel px-5 py-14 text-center sm:px-6 sm:py-18">
      <h2 className="text-xl font-semibold">Create your first roadmap</h2>
      <p className="text-sub">
        Give it a title, then add the topics you want to learn.
      </p>
      <Button className="mt-4 h-12 sm:h-10" onClick={onCreate}>
        Create roadmap
      </Button>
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
