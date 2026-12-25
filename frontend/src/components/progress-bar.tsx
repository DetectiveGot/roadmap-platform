import { cn } from "@/lib/cn";

/** Decorative: always show the percentage as text beside it. */
export function ProgressBar({
  progress,
  className,
}: {
  progress: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn("h-2 overflow-hidden rounded-sm bg-track", className)}
    >
      <div
        className="h-full rounded-sm bg-brand"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}
