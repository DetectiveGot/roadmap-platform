import { type ReactNode, useId } from "react";
import { buttonStyles } from "@/components/button";
import { cn } from "@/lib/cn";

/** A titled part at the side of the topic's page. */
export function DetailsSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1">
      <h2 id={id} className="flex h-8 items-center text-sm font-medium text-muted">
        {title}
      </h2>
      {children}
    </section>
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
