import { ChevronDown, ExternalLink } from "lucide-react";
import { useId, useState } from "react";
import { buttonStyles } from "@/components/button";
import { useConfirmation } from "@/components/confirmation";
import {
  Menu,
  MenuContent,
  MenuDivider,
  MenuItem,
  MenuTrigger,
} from "@/components/menu";
import { useRoadmap } from "@/lib/api/roadmaps";
import type { Topic } from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { useTopicActions } from "./topic-actions";
import { chatAddress, topicQuestion } from "./topic-question";

const CHATS = [
  { name: "ChatGPT", address: "https://chatgpt.com/" },
  { name: "Claude", address: "https://claude.ai/new" },
];

/** Opens another website's AI chat. The app itself never talks to an AI. */
export function AskAi({ topic, topics }: { topic: Topic; topics: Topic[] }) {
  const confirm = useConfirmation();
  const { dependencies = [] } = useTopicActions();
  const { data: roadmap } = useRoadmap(topic.roadmap_id);
  const [open, setOpen] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const hintId = useId();
  if (!roadmap) return null;

  const context = {
    roadmapTitle: roadmap.title,
    topic,
    topics,
    dependencies,
  };

  async function copy() {
    try {
      await navigator.clipboard.writeText(topicQuestion(context));
    } catch {
      setCopyFailed(true);
      return;
    }
    setOpen(false);
    confirm("Question copied. Paste it into your AI chat.");
  }

  return (
    <Menu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setCopyFailed(false);
      }}
    >
      <MenuTrigger
        className={cn(
          buttonStyles({ variant: "secondary" }),
          "h-11 px-3 md:h-10",
        )}
      >
        Ask AI
        <ChevronDown aria-hidden className="size-3.5" />
      </MenuTrigger>
      <MenuContent align="start">
        {CHATS.map(({ name, address }) => (
          <MenuItem key={name} asChild className="justify-between">
            <a
              href={chatAddress(address, context)}
              target="_blank"
              rel="noreferrer"
              aria-describedby={hintId}
            >
              Open in {name}
              <ExternalLink aria-hidden className="size-4 text-muted" />
            </a>
          </MenuItem>
        ))}
        <MenuDivider />
        <MenuItem
          onSelect={(event) => {
            // Stays open until copying worked, so a problem can show here.
            event.preventDefault();
            void copy();
          }}
        >
          Copy question
        </MenuItem>
        <p id={hintId} className="px-3 pt-1.5 pb-2.5 text-sm text-muted">
          Sends this topic and your progress, not your notes.
        </p>
        {copyFailed && (
          <p role="alert" className="px-3 pb-2.5 text-sm text-danger">
            Your browser didn’t allow copying. Open ChatGPT or Claude instead.
          </p>
        )}
      </MenuContent>
    </Menu>
  );
}
