import type { LearningStatus } from "@/lib/api/topics";
import { cn } from "@/lib/cn";

export const STATUS_LABELS: Record<LearningStatus, string> = {
  completed: "Completed",
  already_known: "Already known",
  in_progress: "In progress",
  skipped: "Skipped",
  not_started: "Not started",
};

const COLOURS: Record<LearningStatus, string> = {
  completed: "text-done",
  already_known: "text-done",
  in_progress: "text-brand",
  skipped: "text-muted",
  not_started: "text-muted",
};

/** Each status has its own shape. Always put its label beside it as text. */
export function StatusIcon({
  status,
  className,
}: {
  status: LearningStatus;
  className?: string;
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      className={cn("size-4 shrink-0", COLOURS[status], className)}
    >
      {status === "completed" ? (
        <>
          <circle cx="8" cy="8" r="7" fill="currentColor" />
          <path
            d="m5 8.2 2.2 2.2L11 6"
            fill="none"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-panel"
          />
        </>
      ) : status === "already_known" ? (
        <path d="m8 1 7 7-7 7-7-7z" fill="currentColor" />
      ) : (
        <>
          <circle
            cx="8"
            cy="8"
            r="6.25"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          {status === "in_progress" && (
            <path d="M8 1.75a6.25 6.25 0 0 1 0 12.5z" fill="currentColor" />
          )}
          {status === "skipped" && (
            <path
              d="M5.25 8h5.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          )}
        </>
      )}
    </svg>
  );
}
