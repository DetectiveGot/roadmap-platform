import { Ellipsis } from "lucide-react";
import { useRef } from "react";
import { buttonStyles } from "@/components/button";
import {
  Menu,
  MenuContent,
  MenuDivider,
  MenuItem,
  MenuTrigger,
} from "@/components/menu";
import type { Topic } from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { canHaveSubtopics, destinationsFor } from "@/lib/topic-tree";
import { useTopicActions } from "./topic-actions";

/** The "⋯" button on the topic's page. */
export function TopicMenu({ topic, topics }: { topic: Topic; topics: Topic[] }) {
  const { add, edit, move, remove } = useTopicActions();
  const chosen = useRef<((topic: Topic) => void) | null>(null);
  const hasDestination = destinationsFor(topics, topic).some(
    ({ problem }) => !problem,
  );
  return (
    <Menu>
      <MenuTrigger
        aria-label={`Actions for ${topic.title}`}
        className={cn(
          buttonStyles({ variant: "secondary" }),
          "size-11 shrink-0 px-0 md:size-10",
        )}
      >
        <Ellipsis aria-hidden className="size-4" />
      </MenuTrigger>
      <MenuContent
        align="start"
        className="sm:w-70"
        onClosed={() => {
          chosen.current?.(topic);
          chosen.current = null;
        }}
      >
        <MenuItem onSelect={() => (chosen.current = edit)}>Edit topic</MenuItem>
        <ItemWithReason
          label="Add subtopic"
          reason={
            canHaveSubtopics(topics, topic.id)
              ? null
              : "Topics can be three levels deep"
          }
          onSelect={() => (chosen.current = add)}
        />
        <ItemWithReason
          label="Move to…"
          reason={hasDestination ? null : "There’s nowhere else to move it"}
          onSelect={() => (chosen.current = move)}
        />
        <MenuDivider />
        <MenuItem
          className="text-danger"
          onSelect={() => (chosen.current = remove)}
        >
          Delete topic
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

/** With a reason, the item cannot be chosen and says why. */
function ItemWithReason({
  label,
  reason,
  onSelect,
}: {
  label: string;
  reason: string | null;
  onSelect: () => void;
}) {
  return (
    <MenuItem
      disabled={reason !== null}
      className={cn(reason && "h-15 flex-col items-start justify-center gap-0")}
      onSelect={onSelect}
    >
      {label}
      {reason && <span className="text-sm">{reason}</span>}
    </MenuItem>
  );
}
