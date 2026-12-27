import { CircleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button, buttonStyles } from "@/components/button";
import { cn } from "@/lib/cn";

/** The same dots as behind the graph. */
export function Dots() {
  return (
    <svg aria-hidden className="absolute inset-0 size-full">
      <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse">
        <circle cx="12" cy="12" r="1" className="fill-line" />
      </pattern>
      <rect width="100%" height="100%" fill="url(#dots)" />
    </svg>
  );
}

/** What the graph's space shows when there is no graph in it. */
function Backdrop({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex size-full items-center justify-center px-5">
      <Dots />
      {children}
    </div>
  );
}

export function LoadingGraph() {
  const card = "h-28 w-62 shrink-0 rounded-lg border border-outline bg-panel max-md:h-30 max-md:w-65";
  return (
    <Backdrop>
      <div className="relative flex flex-col items-center gap-8 max-md:size-full max-md:flex-col-reverse max-md:justify-end max-md:gap-10 max-md:pt-8">
        <div className="flex gap-24 max-md:flex-col max-md:gap-15">
          <div className={card} />
          <div className={cn(card, "max-lg:hidden")} />
          <div className={cn(card, "max-xl:hidden")} />
        </div>
        <p role="status" className="font-medium text-sub max-md:self-start">
          Arranging topics…
        </p>
      </div>
    </Backdrop>
  );
}

function Message({
  role,
  icon,
  title,
  description,
  children,
}: {
  role?: "alert";
  icon?: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Backdrop>
      <div
        role={role}
        className="relative flex w-full max-w-130 flex-col items-center gap-2 rounded-xl border border-outline bg-panel px-5 py-8 text-center md:px-6 md:py-10"
      >
        {icon}
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="text-sub">{description}</p>
        <div className="flex gap-2 pt-3 max-md:w-full max-md:flex-col-reverse">
          {children}
        </div>
      </div>
    </Backdrop>
  );
}

export function EmptyGraph({ addTopicButton }: { addTopicButton: ReactNode }) {
  return (
    <Message
      title="No topics yet"
      description="Add a topic to start this graph."
    >
      {addTopicButton}
    </Message>
  );
}

export function GraphProblem({
  roadmapId,
  selectedId,
  onRetry,
}: {
  roadmapId: string;
  selectedId: string | undefined;
  onRetry: () => void;
}) {
  return (
    <Message
      role="alert"
      icon={<CircleAlert aria-hidden className="size-5 text-danger" />}
      title="The graph couldn’t be arranged"
      description="You can still use all your topics in Explorer."
    >
      <Link
        href={`/roadmaps/${roadmapId}${selectedId ? `/topics/${selectedId}` : ""}`}
        className={cn(buttonStyles({ variant: "secondary" }), "h-11 md:h-10")}
      >
        Open Explorer
      </Link>
      <Button className="h-11 md:h-10" onClick={onRetry}>
        Try again
      </Button>
    </Message>
  );
}

export function MissingTopic({ roadmapId }: { roadmapId: string }) {
  return (
    <Message
      role="alert"
      icon={<CircleAlert aria-hidden className="size-5 text-danger" />}
      title="This topic isn’t available"
      description="It may have been deleted."
    >
      <Link href={`/roadmaps/${roadmapId}`} className={buttonStyles()}>
        Go to the overview
      </Link>
    </Message>
  );
}
