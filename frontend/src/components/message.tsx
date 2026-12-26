import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Replaces content that failed to load. `children` is the way forward. */
export function ErrorMessage({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-4 rounded-xl border border-outline bg-panel px-6 py-16 text-center"
    >
      <CircleAlert aria-hidden className="size-5 text-danger" />
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="text-sub">{description}</p>
      </div>
      {children}
    </div>
  );
}

/** A problem shown beside content that is still there. */
export function Notice({
  title,
  description,
  role = "alert",
  className,
  children,
}: {
  title: string;
  description: string;
  /** Use "none" inside an element that already announces its content. */
  role?: "alert" | "none";
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      role={role}
      className={cn("flex gap-2.5 rounded-lg bg-raised p-3.5 text-sm", className)}
    >
      <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
      <div className="flex flex-1 flex-col gap-0.5">
        <p className="font-semibold">{title}</p>
        <p className="text-sub">{description}</p>
      </div>
      {children}
    </div>
  );
}
