import { useState } from "react";
import { useIsSavingNote, useNote } from "@/lib/api/notes";
import { textActionStyles } from "./details-section";
import { NoteEditor, NotesSection } from "./note-editor";
import { LoadingNote } from "./note-preview";

/** Loads the user's note about this topic, then hands it to the editor. */
export function TopicNotes({ topicId }: { topicId: string }) {
  const { data: note, error, refetch } = useNote(topicId);
  const isSaving = useIsSavingNote(topicId);
  /*
   * Leaving a topic saves its note. Someone who comes right back must not start
   * from the text before that save, so the editor waits for it. Once open, it
   * stays open.
   */
  const [ready, setReady] = useState(false);
  if (!ready && note !== undefined && !isSaving) setReady(true);

  if (ready && note !== undefined) {
    return <NoteEditor topicId={topicId} savedText={note?.content ?? ""} />;
  }
  return (
    <NotesSection>
      {error && note === undefined ? (
        <div className="flex flex-col gap-1">
          <p className="text-sm text-sub">Your note didn’t load.</p>
          <button
            type="button"
            className={textActionStyles}
            onClick={() => refetch()}
          >
            Try again
          </button>
        </div>
      ) : (
        <LoadingNote />
      )}
    </NotesSection>
  );
}
