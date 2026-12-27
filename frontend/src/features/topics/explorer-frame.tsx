"use client";

import { PanelLeft, Plus } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button, buttonStyles } from "@/components/button";
import { ErrorMessage, Notice } from "@/components/message";
import { Sheet } from "@/components/sheet";
import { errorMessage, isMissing, isUnconfirmed } from "@/lib/api/errors";
import { useRoadmap } from "@/lib/api/roadmaps";
import { useTopics } from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { isPhone } from "@/lib/phone";
import { setExplorerHidden, useExplorerHidden } from "./explorer-visibility";
import { TopicActionsProvider, useTopicActions } from "./topic-actions";
import { LoadingTopics, TopicExplorer } from "./topic-explorer";

/**
 * Everything around the overview and topic pages. `children` only shows once the
 * roadmap and its topics have loaded, so pages inside can rely on both.
 */
export function ExplorerFrame({
  roadmapId,
  selectedId,
  topBar,
  children,
}: {
  roadmapId: string;
  selectedId: string | undefined;
  topBar: ReactNode;
  children: ReactNode;
}) {
  const roadmap = useRoadmap(roadmapId);
  const topics = useTopics(roadmapId);
  const [sheetOpen, setSheetOpen] = useState(false);
  const explorer = useRef<HTMLElement>(null);
  const toggleButton = useRef<HTMLButtonElement>(null);
  const hidden = useExplorerHidden();

  function toggleExplorer() {
    // The shortcut also works while an error replaces the whole page.
    if (!toggleButton.current) return;
    // Otherwise keyboard focus is lost together with the explorer.
    if (explorer.current?.contains(document.activeElement)) {
      toggleButton.current?.focus();
    }
    setExplorerHidden(!hidden);
  }
  useExplorerShortcut(toggleExplorer);

  const failed = [roadmap, topics].filter(({ error }) => error);
  const loaded = roadmap.data && topics.data;
  const error = failed[0]?.error;
  const retry = () => failed.forEach((query) => void query.refetch());

  // This also replaces old data: the roadmap is certainly gone.
  if (failed.some((query) => isMissing(query.error))) {
    return (
      <MessagePage topBar={topBar}>
        <ErrorMessage
          title="This page isn’t available"
          description="It may have been deleted, or it belongs to another account."
        >
          <Link href="/" className={buttonStyles()}>
            Go to my roadmaps
          </Link>
        </ErrorMessage>
      </MessagePage>
    );
  }
  if (error && !loaded) {
    return (
      <MessagePage topBar={topBar}>
        <ErrorMessage
          title="This roadmap didn’t load"
          description={errorMessage(error)}
        >
          <Button onClick={retry}>Try again</Button>
        </ErrorMessage>
      </MessagePage>
    );
  }

  // On a phone the topics are in the sheet, which covers the page.
  const inSheet = {
    canDrag: false,
    onNavigate: () => setSheetOpen(false),
  };
  const inExplorer = { canDrag: true };
  const showTopics = (options: typeof inSheet | typeof inExplorer) =>
    loaded ? (
      <TopicExplorer
        roadmapId={roadmapId}
        topics={topics.data}
        selectedId={selectedId}
        {...options}
      />
    ) : (
      <LoadingTopics />
    );

  function showExplorer() {
    if (isPhone()) setSheetOpen(true);
    else setExplorerHidden(false);
  }

  return (
    <TopicActionsProvider
      roadmapId={roadmapId}
      selectedId={selectedId}
      onCheckTopics={showExplorer}
    >
      <div className="flex min-h-dvh flex-col md:h-dvh">
        {topBar}
        <div className="flex h-15 shrink-0 items-center justify-between gap-4 px-3.5 pb-2 md:h-12 md:pr-4 md:pl-6">
          <Sheet
            title="Topics"
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            action={
              loaded && (
                <AddTopicButton
                  className="text-link"
                  onOpen={() => setSheetOpen(false)}
                />
              )
            }
            trigger={
              <Button
                variant="secondary"
                className="h-11 border border-outline bg-panel md:hidden"
              >
                <PanelLeft aria-hidden className="size-4" />
                Topics
              </Button>
            }
          >
            {showTopics(inSheet)}
          </Sheet>
          <div className="flex min-w-0 items-center gap-3 max-md:hidden">
            <button
              ref={toggleButton}
              type="button"
              aria-expanded={!hidden}
              aria-keyshortcuts="Control+B Meta+B"
              title={`${hidden ? "Show" : "Hide"} topics (Ctrl/⌘ + B)`}
              onClick={toggleExplorer}
              className={cn(
                "flex shrink-0 cursor-pointer items-center gap-2 rounded-md text-sm font-semibold",
                hidden
                  ? "-ml-2 h-9 border border-outline bg-panel px-3.5"
                  : "-m-2 p-2",
              )}
            >
              <PanelLeft aria-hidden className="size-4.5" />
              <span className={cn(!hidden && "sr-only")}>
                {hidden ? "Show topics" : "Hide topics"}
              </span>
            </button>
            {loaded ? (
              <p className="truncate font-semibold">{roadmap.data.title}</p>
            ) : (
              <div className="h-4 w-33 rounded-md bg-raised" />
            )}
          </div>
          <ViewSwitch roadmapId={roadmapId} selectedId={selectedId} />
        </div>

        {/* Always present, because screen readers only announce changes inside it. */}
        <div role="status" className="contents">
          {loaded && error && (
            <div className="px-3.5 pb-3 md:px-4">
              <Notice
                role="none"
                title="This roadmap may be out of date"
                description={
                  isUnconfirmed(error)
                    ? "Check your connection, then try again."
                    : errorMessage(error)
                }
                className="items-center border border-outline bg-panel"
              >
                <Button
                  variant="secondary"
                  className="h-11 md:h-10"
                  disabled={failed.some(({ isFetching }) => isFetching)}
                  onClick={retry}
                >
                  Try again
                </Button>
              </Notice>
            </div>
          )}
        </div>

        <div className="flex flex-1 md:min-h-0 md:gap-3 md:px-4 md:pb-4">
          {!hidden && (
            <aside
              ref={explorer}
              className="flex w-76 shrink-0 flex-col gap-0.5 overflow-y-auto rounded-xl border border-outline bg-panel px-3 py-4 max-md:hidden"
            >
              <div className="flex h-9 shrink-0 items-center justify-between px-2 text-sm font-medium">
                <p className="text-muted">Topics</p>
                {loaded && <AddTopicButton icon />}
              </div>
              {showTopics(inExplorer)}
            </aside>
          )}
          {/* The key starts each page at the top. `scroll-pt` keeps the cursor out
              from under the notes' title row, which stays while scrolling. */}
          <main
            key={selectedId ?? "overview"}
            className="min-w-0 flex-1 rounded-t-xl border-t border-outline bg-panel md:scroll-pt-36 md:overflow-y-auto md:rounded-xl md:border"
          >
            {loaded ? children : <LoadingPage />}
          </main>
        </div>
      </div>
    </TopicActionsProvider>
  );
}

function AddTopicButton({
  icon = false,
  className,
  onOpen,
}: {
  icon?: boolean;
  className?: string;
  /** Runs first, to get anything out of the way of the dialog. */
  onOpen?: () => void;
}) {
  const { add } = useTopicActions();
  return (
    <button
      type="button"
      onClick={() => {
        onOpen?.();
        add(null);
      }}
      // The negative margin keeps the tap area from taking up space.
      className={cn(
        "-m-2 flex h-11 cursor-pointer items-center gap-1.5 rounded-md p-2 text-sm font-medium md:h-9",
        className,
      )}
    >
      {icon && <Plus aria-hidden className="size-3.5" />}
      Add topic
    </button>
  );
}

function MessagePage({
  topBar,
  children,
}: {
  topBar: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      {topBar}
      <main className="mx-auto max-w-4xl px-4 py-5 sm:py-10">{children}</main>
    </>
  );
}

function ViewSwitch({
  roadmapId,
  selectedId,
}: {
  roadmapId: string;
  selectedId: string | undefined;
}) {
  const itemStyles =
    "flex h-9 items-center rounded-md px-3.5 text-sm md:h-8 md:px-4";
  return (
    <nav
      aria-label="View"
      className="flex shrink-0 gap-1 rounded-lg border border-outline bg-panel p-1"
    >
      <span
        aria-current="true"
        className={cn(itemStyles, "bg-raised font-semibold")}
      >
        Explorer
      </span>
      <Link
        href={`/roadmaps/${roadmapId}/graph${selectedId ? `?topic=${selectedId}` : ""}`}
        className={cn(itemStyles, "font-medium text-sub")}
      >
        Graph
      </Link>
    </nav>
  );
}

function LoadingPage() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5 px-5 py-7 md:px-12 md:py-12">
      <p role="status" className="text-sm text-muted">
        Loading roadmap…
      </p>
      <div className="h-9 w-3/5 rounded-md bg-raised md:w-80" />
      <div className="h-4.5 w-11/12 rounded-md bg-raised md:w-110" />
    </div>
  );
}

/** Ctrl + B, or ⌘ + B on a Mac. Ignored while typing and on phones. */
function useExplorerShortcut(onPress: () => void) {
  const latest = useRef(onPress);
  useEffect(() => {
    latest.current = onPress;
  });
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!isShortcut(event) || isBusyElsewhere(event.target)) return;
      if (isPhone()) return;
      event.preventDefault();
      latest.current();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

function isShortcut(event: KeyboardEvent) {
  if (event.ctrlKey === event.metaKey || event.altKey || event.shiftKey) {
    return false;
  }
  if (event.repeat) return false;
  // On a keyboard without Latin letters, such as Thai, `key` is another letter.
  // Then the position of the key decides.
  return /^[a-z]$/i.test(event.key)
    ? event.key.toLowerCase() === "b"
    : event.code === "KeyB";
}

/** Typing, or using a dialog or menu that covers the explorer. */
function isBusyElsewhere(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest("input, textarea, select, [role=dialog], [role=menu]") !==
        null)
  );
}
