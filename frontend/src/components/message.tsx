import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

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
