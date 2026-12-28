import { ChevronDown, Ellipsis } from "lucide-react";
import { StatusIcon } from "@/components/status-icon";
import { cn } from "@/lib/cn";

const DESCRIPTION =
  "Example topic called Motors, which is in progress. Its note explains how much power a motor needs, with a formula.";

/** A picture of a topic with a note. Nothing in it can be clicked. */
export function ExampleTopic() {
  return (
    <div
      role="img"
      aria-label={DESCRIPTION}
      className="flex flex-col rounded-xl border border-line bg-panel px-5 py-6 md:px-12 md:py-10"
    >
      <p className="mb-2 text-sm font-medium text-muted max-md:hidden">
        Build a robot
      </p>
      <p className="text-3xl font-semibold tracking-heading md:text-5xl">Motors</p>
      <p className="mt-2 text-sub max-md:hidden">
        Make the wheels turn, and control their speed.
      </p>
      <div className="mt-3 flex gap-2 md:mt-5">
        <span className="flex items-center gap-2 text-sm font-semibold md:h-10 md:rounded-md md:bg-raised md:px-3">
          <StatusIcon status="in_progress" />
          In progress
          <ChevronDown className="size-3.5 text-sub max-md:hidden" />
        </span>
        <MoreButton className="size-10" />
      </div>
      <div className="mt-8 flex items-center gap-2.5 max-md:hidden">
        <p className="text-xl font-semibold">Notes</p>
        <span className="flex-1 text-sm text-muted">Saved</span>
        <span className="flex h-9 items-center rounded-lg bg-raised p-1 text-sm">
          <span className="px-3 font-medium text-sub">Write</span>
          <span className="flex h-full items-center rounded-md bg-panel px-3 font-semibold">
            Preview
          </span>
        </span>
        <MoreButton className="size-9" />
      </div>
      <div className="mt-5 border-t border-line pt-5 font-serif">
        <p className="text-reading-lg font-medium md:text-reading-xl">
          How much power it needs
        </p>
        <p className="mt-2 text-lg/7 md:mt-4 md:text-reading">
          A motor turns electricity into movement. More voltage makes it spin
          faster, and a heavier robot makes it draw more current.
        </p>
        <p className="mt-4 rounded-md bg-raised p-4 text-center text-2xl italic md:p-5 md:text-reading-xl">
          P = V × I
        </p>
      </div>
    </div>
  );
}

function MoreButton({ className }: { className: string }) {
  return (
    <span
      className={cn(
        "flex items-center justify-center rounded-md bg-raised text-sub max-md:hidden",
        className,
      )}
    >
      <Ellipsis className="size-4" />
    </span>
  );
}
