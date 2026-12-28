"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { readRoadmapList } from "@/lib/roadmap-list";
import { goToLine, ListBox } from "./list-box";
import { ListCheck, summaryOf } from "./list-check";

/** The whole "Create from a list" screen. */
export function CreateFromList() {
  const [text, setText] = useState("");
  const settled = useSettled(text);
  const list = useMemo(() => readRoadmapList(settled), [settled]);
  const box = useRef<HTMLTextAreaElement>(null);

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link
          href="/"
          className="flex h-11 items-center gap-1 self-start text-sm text-sub sm:h-6"
        >
          <ChevronLeft aria-hidden className="size-4" />
          My roadmaps
        </Link>
        <h1 className="text-2xl font-semibold sm:text-4xl">
          Create from a list
        </h1>
        <p className="text-sub">
          Write all your topics at once, and turn them into a roadmap.
        </p>
      </div>
      <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-2">
        <Card>
          <ListBox
            text={text}
            onChange={setText}
            box={box}
            showHelp={list.topics.length > 0 || list.problems.length > 0}
          />
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">2. Check and create</h2>
          <p role="status" className="sr-only">
            {summaryOf(list)}
          </p>
          <ListCheck
            text={settled}
            list={list}
            onGoToLine={(line) => box.current && goToLine(box.current, line)}
          />
        </Card>
      </div>
    </>
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-5 rounded-xl border border-outline bg-panel p-5 sm:p-7">
      {children}
    </section>
  );
}

const PAUSE = 300;

/**
 * The text after a short pause in typing. Otherwise every new line would show a
 * problem for a moment, because a dash alone is a topic without a name.
 */
function useSettled(text: string) {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), PAUSE);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}
