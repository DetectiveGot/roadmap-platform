import { PanelLeft, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/button";
import { Sheet } from "@/components/sheet";
import { useTopics } from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { useTopicActions } from "./topic-actions";
import { LoadingTopics, TopicExplorer } from "./topic-explorer";

type TopicsSheetProps = {
  roadmapId: string;
  selectedId: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** The "Topics" button on phones, and the list of topics that it opens. */
export function TopicsSheet({
  roadmapId,
  selectedId,
  open,
  onOpenChange,
}: TopicsSheetProps) {
  const topics = useTopics(roadmapId);
  // The sheet covers the page, so anything chosen in it also closes it.
  const close = () => onOpenChange(false);
  return (
    <Sheet
      title="Topics"
      open={open}
      onOpenChange={onOpenChange}
      action={
        topics.data && <AddTopicButton className="text-link" onOpen={close} />
      }
      trigger={
        <Button
          variant="secondary"
          className="h-11 border border-outline bg-panel md:hidden"
        >
          <PanelLeft aria-hidden className="size-4" />
          Topics
        </Button>
      }
    >
      {topics.data ? (
        <TopicExplorer
          roadmapId={roadmapId}
          topics={topics.data}
          selectedId={selectedId}
          onNavigate={close}
        />
      ) : (
        <LoadingTopics />
      )}
    </Sheet>
  );
}

/** For a page that never has to open the sheet itself. */
export function TopicsButton(
  props: Omit<TopicsSheetProps, "open" | "onOpenChange">,
) {
  const [open, setOpen] = useState(false);
  return <TopicsSheet {...props} open={open} onOpenChange={setOpen} />;
}

export function AddTopicButton({
  icon = false,
  className,
  onOpen,
}: {
  icon?: boolean;
  className?: string;
  /** Runs first, to get anything out of the way of the dialog. */
  onOpen?: () => void;
}) {
  const { add } = useTopicActions();
  return (
    <button
      type="button"
      onClick={() => {
        onOpen?.();
        add(null);
      }}
      // The negative margin keeps the tap area from taking up space.
      className={cn(
        "-m-2 flex h-11 cursor-pointer items-center gap-1.5 rounded-md p-2 text-sm font-medium md:h-9",
        className,
      )}
    >
      {icon && <Plus aria-hidden className="size-3.5" />}
      Add topic
    </button>
  );
}
