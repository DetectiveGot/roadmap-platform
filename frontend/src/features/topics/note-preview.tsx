import dynamic from "next/dynamic";

/*
 * Drawing math needs a lot of code, so it is downloaded only once there is a
 * note to show. The app has no other way to recover if that download fails.
 */
export const NotePreview = dynamic(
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

export function LoadingNote() {
  return (
    <div className="flex flex-col gap-4">
      <span className="sr-only">Loading…</span>
      {["w-2/5", "w-11/12", "w-5/6", "w-3/5"].map((width) => (
        <div key={width} className={`h-3.5 rounded-md bg-track ${width}`} />
      ))}
    </div>
  );
}
