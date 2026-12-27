import { Lock } from "lucide-react";
import { useAvailability } from "@/lib/api/topics";
import { listNames } from "@/lib/format";

/** Says why every topic of this group is blocked: the topic around it is. */
export function BlockedGroup({
  roadmapId,
  parentId,
}: {
  roadmapId: string;
  parentId: string;
}) {
  const { data } = useAvailability(roadmapId, parentId);
  const names = data?.unmet_prerequisites.map(({ title }) => title) ?? [];
  return (
    <p className="flex min-h-10 items-center gap-2 rounded-lg border border-outline bg-panel px-3.5 py-2 text-sm font-medium text-sub">
      <Lock aria-hidden className="size-3.5 shrink-0" />
      <span className="min-w-0 wrap-anywhere">
        This group is blocked
        {names.length > 0 &&
          ` until ${listNames(names)} ${names.length === 1 ? "is" : "are"} finished`}
      </span>
    </p>
  );
}
