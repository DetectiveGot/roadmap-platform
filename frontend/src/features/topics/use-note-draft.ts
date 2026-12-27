import { useCallback, useEffect, useRef, useState } from "react";
import { useAccount } from "@/lib/account";
import { useDeleteNote, useSaveNote } from "@/lib/api/notes";
import { guardLeaving } from "@/lib/leave-guard";
import { createNoteSaver, type SaveState } from "@/lib/note-saver";
import {
  keepUnsavedNote,
  readUnsavedNote,
  removeUnsavedNote,
} from "@/lib/unsaved-note";

/** Leaving waits this long for a save before it asks. */
const LEAVE_WAIT_MS = 3_000;

/** One topic's note while it is open: its text, saving, and leaving safely. */
export function useNoteDraft(topicId: string, savedText: string) {
  const { user } = useAccount();
  const { mutateAsync: send } = useSaveNote(topicId);
  const { mutateAsync: deleteSaved } = useDeleteNote(topicId);
  /** What the user typed. Until then, the saved text shows. */
  const [draft, setDraft] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>({ status: "saved" });
  /** The last failed save. It stays until a save works, so it does not flicker. */
  const [problem, setProblem] = useState<unknown>(null);
  /** Text from an earlier visit that never got saved. */
  const [found, setFound] = useState(() => {
    const copy = readUnsavedNote(user.id, topicId);
    return copy?.trim() && copy !== savedText ? copy : null;
  });
  /** Set while "Leave without saving?" is open. */
  const [leaving, setLeaving] = useState<{
    answer: (leave: boolean) => void;
  } | null>(null);
  const saver = useRef<ReturnType<typeof createNoteSaver>>(null);

  function write(text: string) {
    saver.current ??= createNoteSaver({
      savedText,
      send,
      onState: (state) => {
        setSaveState(state);
        if (state.status === "failed") setProblem(state.error);
        if (state.status === "saved") {
          setProblem(null);
          removeUnsavedNote(user.id, topicId);
        }
      },
    });
    // First, because `change` removes the copy if nothing is left to save.
    keepUnsavedNote(user.id, topicId, text);
    saver.current.change(text);
    setDraft(text);
  }

  /** Goes back to the saved text. */
  const discard = useCallback(() => {
    saver.current?.stop();
    saver.current = null;
    setDraft(null);
    setSaveState({ status: "saved" });
    setProblem(null);
    removeUnsavedNote(user.id, topicId);
  }, [topicId, user.id]);

  async function remove() {
    // A save that arrives after the deletion would bring the note back, so
    // finish saving first. If that fails, the text stays until the note is gone.
    await saver.current?.saveNow();
    await deleteSaved();
    // Only what was typed here. Text found from an earlier visit is still offered.
    if (saver.current) discard();
  }

  useEffect(() => {
    const stopGuarding = guardLeaving({
      hasUnsaved: () => saver.current?.hasUnsaved() ?? false,
      ask: async () => {
        const isSaved = await Promise.race([
          saver.current?.saveNow(),
          new Promise<false>((resolve) =>
            setTimeout(() => resolve(false), LEAVE_WAIT_MS),
          ),
        ]);
        if (isSaved) return true;
        const leave = await new Promise<boolean>((answer) =>
          setLeaving({ answer }),
        );
        setLeaving(null);
        if (leave) discard();
        return leave;
      },
    });
    return () => {
      stopGuarding();
      // For any other way out, such as Back in an older browser. The request
      // goes on without this page, and the copy stays if it fails.
      void saver.current?.saveNow();
    };
  }, [discard]);

  return {
    text: draft ?? savedText,
    write,
    saveState,
    problem,
    retry: () => void saver.current?.saveNow(),
    remove,
    leaving,
    found:
      found === null
        ? null
        : {
            restore: () => {
              setFound(null);
              write(found);
            },
            discard: () => {
              setFound(null);
              // Newer typing may have replaced the copy by now.
              if (readUnsavedNote(user.id, topicId) === found) {
                removeUnsavedNote(user.id, topicId);
              }
            },
          },
  };
}
