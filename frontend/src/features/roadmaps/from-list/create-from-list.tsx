"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useAccount } from "@/lib/account";
import { useImportRoadmap } from "@/lib/api/roadmaps";
import { forgetList, keepList, readKeptList } from "@/lib/kept-list";
import { readRoadmapList, toImport } from "@/lib/roadmap-list";
import { AiHelper } from "./ai-helper";
import { goToLine, ListBox } from "./list-box";
import { ListCheck, summaryOf } from "./list-check";

/** The whole "Create from a list" screen. */
export function CreateFromList() {
  const router = useRouter();
  const { user } = useAccount();
  const [text, setText] = useState(() => readKeptList(user.id) ?? "");
  const [settled, settle] = useSettled(text);
  const list = useMemo(() => readRoadmapList(settled), [settled]);
  const box = useRef<HTMLTextAreaElement>(null);

  const create = useImportRoadmap(forgetList);
  // Stays busy after saving, until the new roadmap's page replaces this one.
  const creating = create.isPending || create.isSuccess;
  // Set at once, unlike `isPending`, so two quick presses create one roadmap.
  const sending = useRef(false);

  function change(next: string) {
    setText(next);
    if (readKeptList(user.id) !== null) keepList(user.id, next);
  }

  function createRoadmap() {
    if (sending.current) return;
    // The last words may be newer than the topics on screen.
    const latest = readRoadmapList(text);
    settle(text);
    if (latest.problems.length > 0 || latest.topics.length === 0) return;
    sending.current = true;
    keepList(user.id, text);
    create.mutate(toImport(latest), {
      // Not called if the user has left, so nothing pulls them back.
      onSuccess: (roadmap) => router.push(`/roadmaps/${roadmap.id}`),
      onError: () => {
        sending.current = false;
      },
    });
  }

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link
          href="/roadmaps"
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
          <fieldset
            disabled={creating}
            className="flex min-w-0 flex-col gap-6 disabled:opacity-50"
          >
            <ListBox
              text={text}
              onChange={change}
              box={box}
              showHelp={list.topics.length > 0 || list.problems.length > 0}
            />
            <hr className="border-line" />
            <AiHelper />
          </fieldset>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">2. Check and create</h2>
          <p role="status" className="sr-only">
            {summaryOf(list)}
          </p>
          <ListCheck
            text={settled}
            list={list}
            creating={creating}
            error={create.error}
            onCreate={createRoadmap}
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
 * The function skips the pause.
 */
function useSettled(text: string) {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), PAUSE);
    return () => clearTimeout(timer);
  }, [text]);
  return [settled, setSettled] as const;
}
