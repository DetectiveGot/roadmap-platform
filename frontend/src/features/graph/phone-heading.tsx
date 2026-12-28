import { ChevronLeft } from "lucide-react";
import { Dots } from "@/components/dots";
import { BlockedGroup } from "./blocked-group";
import { isSmallGroup } from "./card-size";
import type { GraphGroup } from "./graph-group";
import { LevelLink } from "./level-link";

/** On phones, the level's name is above the graph, with a link to the one above. */
export function PhoneHeading({
  roadmapId,
  group,
  title,
  levelAbove,
}: {
  roadmapId: string;
  group: GraphGroup;
  title: string;
  /** `null` at the top level. The top level itself has no ID. */
  levelAbove: { id: string | null; title: string } | null;
}) {
  const count = group.topics.length;
  return (
    <div className="relative shrink-0 px-5 pb-2.5">
      <Dots />
      <div className="relative">
        {levelAbove ? (
          <LevelLink
            roadmapId={roadmapId}
            groupId={levelAbove.id}
            aria-label={`Back to ${levelAbove.title}`}
            className="-ml-1 flex h-13 w-fit max-w-full items-center gap-1.5 pt-1.5 text-sm font-semibold text-link"
          >
            <ChevronLeft aria-hidden className="size-4 shrink-0" />
            <span className="truncate">{levelAbove.title}</span>
          </LevelLink>
        ) : (
          <div className="h-4" />
        )}
        <h2 className="truncate text-xl font-semibold">{title}</h2>
        <p className="text-sm text-muted">
          {!levelAbove && "Top level, "}
          {count} {count === 1 ? "topic" : "topics"}
          {!isSmallGroup(count) && ". Drag to see more."}
        </p>
        {group.parent?.available === false && (
          <div className="pt-2.5">
            <BlockedGroup roadmapId={roadmapId} parentId={group.parent.id} />
          </div>
        )}
      </div>
    </div>
  );
}
