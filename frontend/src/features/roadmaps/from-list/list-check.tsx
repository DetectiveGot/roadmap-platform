import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { Button, buttonStyles } from "@/components/button";
import { CopyButton } from "@/components/copy-button";
import { Notice } from "@/components/message";
import { errorMessage, isUnconfirmed } from "@/lib/api/errors";
import type { ListProblem, ListTopic, RoadmapList } from "@/lib/roadmap-list";
import { ListGuide } from "./list-guide";

/** Step 2: what the list makes, or what is wrong with it. */
export function ListCheck({
  text,
  list,
  creating,
  error,
  onCreate,
  onGoToLine,
}: {
  /** The text that `list` was read from. */
  text: string;
  list: RoadmapList;
  creating: boolean;
  /** Why the last try to create it failed. */
  error: Error | null;
  onCreate: () => void;
  onGoToLine: (line: number) => void;
}) {
  if (list.problems.length > 0) {
    return (
      <Problems text={text} problems={list.problems} onGoToLine={onGoToLine} />
    );
  }
  if (list.topics.length === 0) {
    return (
      <>
        <p className="text-sub">Your topics show here as you write.</p>
        <hr className="border-line" />
        <h3 className="leading-5.5 font-semibold">How to write a list</h3>
        <ListGuide />
      </>
    );
  }
  const unconfirmed = isUnconfirmed(error);
  return (
    <>
      {error && (
        <Notice
          title={
            unconfirmed
              ? "We couldn’t confirm your roadmap was created"
              : "We couldn’t create your roadmap"
          }
          description={
            unconfirmed
              ? "Your list is still here. Check your roadmaps before trying again, so you don’t create it twice."
              : errorMessage(error)
          }
        />
      )}
      <div className="flex flex-col gap-1 wrap-anywhere">
        <h3 className="text-xl font-semibold sm:text-2xl">{list.title}</h3>
        {list.description && (
          <p className="whitespace-pre-line text-sub">{list.description}</p>
        )}
        <p className="text-sm text-muted">{summaryOf(list)}</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          disabled={creating}
          className="h-12 sm:h-10"
          onClick={onCreate}
        >
          {creating
            ? "Creating…"
            : unconfirmed
              ? "Create again"
              : "Create roadmap"}
        </Button>
        {unconfirmed && (
          <Link
            href="/roadmaps"
            className={buttonStyles({
              variant: "secondary",
              className: "h-12 sm:h-10",
            })}
          >
            Check my roadmaps
          </Link>
        )}
      </div>
      <hr className="border-line" />
      <Topics topics={list.topics} parentRef={null} />
    </>
  );
}

const count = (number: number, one: string) =>
  `${number.toLocaleString("en")} ${one}${number === 1 ? "" : "s"}`;

/** One line about the list, also read out by screen readers. */
export function summaryOf({ topics, problems }: RoadmapList) {
  if (problems.length > 0) return `${count(problems.length, "problem")} to fix`;
  if (topics.length === 0) return "";
  const links = topics.reduce((sum, topic) => sum + topic.needs.length, 0);
  return (
    count(topics.length, "topic") +
    (links > 0 ? `, ${count(links, "prerequisite")}` : "")
  );
}

function Topics({
  topics,
  parentRef,
}: {
  topics: ListTopic[];
  parentRef: number | null;
}) {
  const group = topics.filter((topic) => topic.parentRef === parentRef);
  if (group.length === 0) return null;
  return (
    <ul className="flex flex-col gap-3.5">
      {group.map((topic) => (
        <li key={topic.ref} className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-0.5 text-sm wrap-anywhere">
            <p
              className={
                parentRef === null
                  ? "text-base leading-5.5 font-semibold"
                  : "text-base leading-5.5"
              }
            >
              {topic.title}
            </p>
            {topic.description && (
              <p className="text-sub">{topic.description}</p>
            )}
            {topic.needs.length > 0 && (
              <p className="text-muted">
                Needs{" "}
                {/* A topic's ref is its place in the list, from 1. */}
                {topic.needs.map((ref) => topics[ref - 1].title).join(", ")}
              </p>
            )}
          </div>
          <div className="pl-6 empty:hidden">
            <Topics topics={topics} parentRef={topic.ref} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Problems({
  text,
  problems,
  onGoToLine,
}: {
  text: string;
  problems: ListProblem[];
  onGoToLine: (line: number) => void;
}) {
  return (
    <>
      <div className="flex flex-col gap-1">
        <h3 className="text-xl font-semibold sm:text-2xl">
          {count(problems.length, "problem")} to fix
        </h3>
        <p className="text-sub">
          Fix them in your list. If an AI chat wrote it, you can copy the
          problems and send them back.
        </p>
      </div>
      <CopyButton
        text={messageForChat(text, problems)}
        copied="Copied. Paste it into your AI chat."
        failed="Your browser didn’t allow copying. Select the problems below and copy them."
        className="h-12 w-full sm:h-10 sm:w-auto"
      >
        Copy problems
      </CopyButton>
      <hr className="border-line" />
      <ul className="flex flex-col gap-5">
        {problems.map((problem, index) => (
          <li key={index} className="flex gap-2.5">
            <CircleAlert
              aria-hidden
              className="mt-0.75 size-4 shrink-0 text-danger"
            />
            <div className="flex min-w-0 flex-col gap-1 wrap-anywhere">
              <h4 className="leading-5.5 font-semibold">{problem.title}</h4>
              <p className="text-sm text-sub">{problem.detail}</p>
              <button
                type="button"
                className="-my-3 cursor-pointer self-start py-3 text-sm font-semibold text-link"
                onClick={() => onGoToLine(problem.line)}
              >
                Go to line {problem.line}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Quotes each line, because the chat may have a different version of the list. */
function messageForChat(text: string, problems: ListProblem[]) {
  const lines = text.split("\n");
  return [
    "Please fix these problems in the list. Reply with only the whole list in a code block, in the same format.",
    "",
    ...problems.map(
      ({ line, title, detail }) =>
        `- Line ${line}, "${lines[line - 1].trim()}": ${title}. ${detail}`,
    ),
  ].join("\n");
}
