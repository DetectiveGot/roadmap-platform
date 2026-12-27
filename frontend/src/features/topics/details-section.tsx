import { type ReactNode, useId } from "react";
import { buttonStyles } from "@/components/button";
import { cn } from "@/lib/cn";

/** A titled part of the topic's page or of a dialog. */
export function DetailsSection({
  title,
  action,
  children,
}: {
  title: string;
  /** Shown beside the title. */
  action?: ReactNode;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h2 id={id} className="text-sm font-medium text-muted">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** The small button beside a section's title. */
export function SectionAction({
  label,
  name,
  onPress,
}: {
  label: string;
  /** The full name, for screen readers. */
  name: string;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={name}
      onClick={onPress}
      className="h-11 cursor-pointer rounded-md px-2 text-sm font-semibold text-link md:h-8"
    >
      {label}
    </button>
  );
}

/** Replaces the content of a phone tab that didn't load. */
export function FailedTab({
  title,
  onRetry,
}: {
  title: string;
  onRetry: () => void;
}) {
  return (
    <DetailsSection
      title={`${title} didn’t load`}
      action={
        <SectionAction label="Try again" name="Try again" onPress={onRetry} />
      }
    />
  );
}

export function LoadingLines({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-2.5 py-2">
      <span className="sr-only">{label}</span>
      <div className="h-3.5 w-45 max-w-full rounded-md bg-track" />
      <div className="h-3.5 w-28 max-w-full rounded-md bg-track" />
    </div>
  );
}

/** Looks like a link, for a link or a button inside text. */
export const textActionStyles = cn(
  buttonStyles({ variant: "secondary" }),
  "h-11 self-start bg-transparent px-0 text-left text-link md:h-10",
);
