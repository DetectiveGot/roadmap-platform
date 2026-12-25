import { CircleCheck } from "lucide-react";

/**
 * A short message at the bottom of the screen. Keep it rendered with no text
 * when there is nothing to say: screen readers only announce changes to an
 * element that was already there.
 */
export function Confirmation({ text }: { text: string | null }) {
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-6 z-10 flex justify-center"
    >
      {text && (
        <p className="flex items-center gap-2.5 rounded-lg border border-edge bg-raised py-3 pr-4.5 pl-3.5 text-sm font-medium wrap-anywhere sm:border-outline">
          <CircleCheck aria-hidden className="size-4 shrink-0 text-done" />
          {text}
        </p>
      )}
    </div>
  );
}
