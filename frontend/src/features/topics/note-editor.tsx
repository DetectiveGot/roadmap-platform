import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/button";
import { cn } from "@/lib/cn";
import type { SaveState } from "@/lib/note-saver";
import { LeaveDialog, SaveProblem, UnsavedTextFound } from "./note-messages";
import { NoteMenu } from "./note-menu";
import { NotePreview } from "./note-preview";
import { useNoteDraft } from "./use-note-draft";

type Mode = "write" | "preview";

/**
 * The "Notes" part of the page. Its title row stays visible while a long note
 * scrolls, with `controls` at the end and any `message` below. On phones the tab
 * already says "Notes", so only the rest of the row shows.
 */
export function NotesSection({
  status,
  controls,
  message,
  children,
}: {
  status?: ReactNode;
  controls?: ReactNode;
  message?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby="notes" className="flex flex-col gap-5">
      {/* A little wider, to cover the focus outline of the text field below. */}
      <div className={cn(
          "sticky top-0 z-5 -mx-0.5 -mt-2 flex flex-col gap-2 bg-panel px-0.5 pt-2 md:-mt-4 md:gap-3 md:pt-4",
          !controls && !message && "max-md:sr-only",
        )}
      >
        <div
          className={cn(
            "flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line pb-2 md:pb-3",
            !controls && "max-md:sr-only",
          )}
        >
          <h2 id="notes" className="text-xl font-semibold max-md:sr-only">
            Notes
          </h2>
          {status}
          {controls && <div className="ml-auto">{controls}</div>}
        </div>
        {message}
      </div>
      {children}
    </section>
  );
}

/** Reads, writes and saves one topic's note. */
export function NoteEditor({
  topicId,
  topicTitle,
  savedText,
}: {
  topicId: string;
  topicTitle: string;
  /** Empty if there is no note yet. */
  savedText: string;
}) {
  const note = useNoteDraft(topicId, savedText);
  const [mode, setMode] = useState<Mode>("preview");
  /** Once writing has started, an empty note no longer shows "No note yet". */
  const [started, setStarted] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const isBlank = !note.text.trim();

  function show(next: Mode) {
    setMode(next);
    if (next === "write") setStarted(true);
  }

  async function remove() {
    await note.remove();
    // Back to "No note yet".
    setStarted(false);
  }

  useEffect(() => {
    if (mode === "write") field.current?.focus();
  }, [mode]);

  const foundMessage = note.found && (
    <UnsavedTextFound
      onRestore={note.found.restore}
      onDiscard={note.found.discard}
    />
  );

  if (!started && isBlank) {
    return (
      <NotesSection message={foundMessage}>
        <div className="flex flex-col items-center gap-4 px-6 py-10 text-center">
          <div className="flex flex-col gap-2">
            <p className="text-xl font-semibold">No note yet</p>
            <p className="text-sub">
              Write what you learn in Markdown. It saves as you type.
            </p>
          </div>
          <Button onClick={() => show("write")}>Write a note</Button>
        </div>
      </NotesSection>
    );
  }

  return (
    <NotesSection
      status={<SaveStatus state={note.saveState} />}
      controls={
        <div className="flex gap-2">
          <ModeSwitch mode={mode} onChange={show} />
          {mode === "preview" && (
            <NoteMenu topicTitle={topicTitle} onDelete={remove} />
          )}
        </div>
      }
      message={
        <>
          {note.problem !== null && (
            <SaveProblem
              error={note.problem}
              isSaving={note.saveState.status === "saving"}
              onRetry={note.retry}
            />
          )}
          {foundMessage}
        </>
      }
    >
      {/* Hidden instead of removed, so undo and the cursor's place survive. */}
      {started && (
        <textarea
          ref={field}
          aria-label="Note in Markdown"
          hidden={mode !== "write"}
          value={note.text}
          onChange={(event) => note.write(event.target.value)}
          className="field-sizing-content min-h-75 w-full resize-y rounded-lg border border-edge bg-raised p-4 font-mono text-base -outline-offset-1 md:p-5 md:text-code"
        />
      )}
      {mode === "preview" &&
        (isBlank ? (
          <p className="text-sm text-sub">
            Nothing to preview yet. Choose Write to add something.
          </p>
        ) : (
          <NotePreview text={note.text} />
        ))}
      {note.leaving && <LeaveDialog onAnswer={note.leaving.answer} />}
    </NotesSection>
  );
}

function SaveStatus({ state }: { state: SaveState }) {
  const failed = state.status === "failed";
  return (
    <span className={cn("text-sm", failed ? "text-danger" : "text-muted")}>
      {/* Text that waits for typing to stop is not safe yet either. */}
      {failed ? "Not saved yet" : state.status === "saved" ? "Saved" : "Saving…"}
    </span>
  );
}

function ModeSwitch({
  mode,
  onChange,
}: {
  mode: Mode;
  onChange: (mode: Mode) => void;
}) {
  return (
    <div role="group" aria-label="Note" className="flex gap-1 rounded-lg bg-raised p-1">
      {(["write", "preview"] as const).map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={mode === name}
          onClick={() => onChange(name)}
          className={cn(
            "h-9 cursor-pointer rounded-md px-3.5 text-sm md:h-7.5 md:px-3",
            mode === name ? "bg-panel font-semibold" : "font-medium text-sub",
          )}
        >
          {name === "write" ? "Write" : "Preview"}
        </button>
      ))}
    </div>
  );
}
