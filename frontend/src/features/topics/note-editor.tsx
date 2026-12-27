import { CircleAlert } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/button";
import { ApiError, errorMessage, isUnconfirmed } from "@/lib/api/errors";
import { useSaveNote } from "@/lib/api/notes";
import { cn } from "@/lib/cn";
import { createNoteSaver, type SaveState } from "@/lib/note-saver";
import { NotePreview } from "./note-preview";

type Mode = "write" | "preview";

/** The "Notes" part of the page. `controls` sit at the end of the title's row. */
export function NotesSection({
  status,
  controls,
  children,
}: {
  status?: ReactNode;
  controls?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby="notes" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line pb-5">
        <h2 id="notes" className="text-xl font-semibold">
          Notes
        </h2>
        {status}
        {controls && <div className="ml-auto">{controls}</div>}
      </div>
      {children}
    </section>
  );
}

/** Reads, writes and saves one topic's note. */
export function NoteEditor({
  topicId,
  savedText,
}: {
  topicId: string;
  /** Empty if there is no note yet. */
  savedText: string;
}) {
  const { mutateAsync: save } = useSaveNote(topicId);
  const [mode, setMode] = useState<Mode>("preview");
  /** Once writing has started, an empty note no longer shows "No note yet". */
  const [started, setStarted] = useState(false);
  /** What the user typed. Until then, the saved text shows. */
  const [draft, setDraft] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>({ status: "saved" });
  /** The last failed save. It stays until a save works, so it does not flicker. */
  const [problem, setProblem] = useState<unknown>(null);
  const saver = useRef<ReturnType<typeof createNoteSaver>>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  const text = draft ?? savedText;

  function write(next: string) {
    saver.current ??= createNoteSaver({
      savedText,
      send: save,
      onState: (state) => {
        setSaveState(state);
        if (state.status === "failed") setProblem(state.error);
        if (state.status === "saved") setProblem(null);
      },
    });
    saver.current.change(next);
    setDraft(next);
  }

  function show(next: Mode) {
    setMode(next);
    if (next === "write") setStarted(true);
  }

  useEffect(() => {
    if (mode === "write") field.current?.focus();
  }, [mode]);

  // Leaving the topic saves at once. The request goes on without this page.
  useEffect(() => () => void saver.current?.saveNow(), []);

  if (!started && !text.trim()) {
    return (
      <NotesSection>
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
      status={<SaveStatus state={saveState} />}
      controls={<ModeSwitch mode={mode} onChange={show} />}
    >
      {problem !== null && (
        <SaveProblem
          error={problem}
          isSaving={saveState.status === "saving"}
          onRetry={() => void saver.current?.saveNow()}
        />
      )}
      {/* Hidden instead of removed, so undo and the cursor's place survive. */}
      {started && (
        <textarea
          ref={field}
          aria-label="Note in Markdown"
          hidden={mode !== "write"}
          value={text}
          onChange={(event) => write(event.target.value)}
          className="field-sizing-content min-h-75 w-full resize-y rounded-lg border border-edge bg-raised p-4 font-mono text-base -outline-offset-1 md:p-5 md:text-code"
        />
      )}
      {mode === "preview" &&
        (text.trim() ? (
          <NotePreview text={text} />
        ) : (
          <p className="text-sm text-sub">
            Nothing to preview yet. Choose Write to add something.
          </p>
        ))}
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

function SaveProblem({
  error,
  isSaving,
  onRetry,
}: {
  error: unknown;
  isSaving: boolean;
  onRetry: () => void;
}) {
  const code = error instanceof ApiError ? error.code : null;
  // Sending the same text again cannot help with these two.
  const isFinal = code === "PAYLOAD_TOO_LARGE" || code === "NOT_FOUND";
  return (
    <div
      role="alert"
      className="flex min-h-14 items-center gap-2.5 rounded-lg bg-raised py-2 pr-2 pl-3.5 text-sm"
    >
      <CircleAlert aria-hidden className="size-4 shrink-0 text-danger" />
      <p className="flex-1">
        {code === "PAYLOAD_TOO_LARGE"
          ? "This note is too long to save. Make it shorter, and it saves again."
          : code === "NOT_FOUND"
            ? "This topic no longer exists. Copy your text if you want to keep it."
            : isUnconfirmed(error)
              ? "Your draft is still here. Check your connection, then try again."
              : `Your draft is still here. ${errorMessage(error)}`}
      </p>
      {!isFinal && (
        <Button
          variant="secondary"
          // Not `disabled`, because that would lose the keyboard focus.
          aria-disabled={isSaving}
          className={cn(
            "h-11 shrink-0 px-2 text-link md:h-10",
            isSaving && "cursor-default opacity-50",
          )}
          onClick={() => !isSaving && onRetry()}
        >
          Try again
        </Button>
      )}
    </div>
  );
}
