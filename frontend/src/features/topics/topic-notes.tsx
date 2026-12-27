import dynamic from "next/dynamic";
import { useNote } from "@/lib/api/notes";
import { textActionStyles } from "./details-section";

/*
 * Drawing math needs a lot of code, so it is downloaded only once there is a
 * note to show. The app has no other way to recover if that download fails.
 */
const RenderedNote = dynamic(
  () =>
    import("./rendered-note").then(
      (file) => file.RenderedNote,
      () => PreviewFailed,
    ),
  { ssr: false, loading: LoadingNote },
);

function PreviewFailed() {
  return (
    <p role="alert" className="text-sm text-sub">
      The preview didn’t load. Reload the page to try again.
    </p>
  );
}

/** The user's own notes about this topic. */
export function TopicNotes({ topicId }: { topicId: string }) {
  const { data: note, error, refetch } = useNote(topicId);
  return (
    <section aria-labelledby="notes" className="flex flex-col gap-5">
      <h2 id="notes" className="border-b border-line pb-5 text-xl font-semibold">
        Notes
      </h2>
      {note?.content.trim() ? (
        <RenderedNote text={note.content} />
      ) : note !== undefined ? (
        <p className="px-6 py-10 text-center text-xl font-semibold">
          No note yet
        </p>
      ) : error ? (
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
    </section>
  );
}

function LoadingNote() {
  return (
    <div className="flex flex-col gap-4">
      <span className="sr-only">Loading…</span>
      {["w-2/5", "w-11/12", "w-5/6", "w-3/5"].map((width) => (
        <div key={width} className={`h-3.5 rounded-md bg-track ${width}`} />
      ))}
    </div>
  );
}
