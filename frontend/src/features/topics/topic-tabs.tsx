import { Tabs } from "radix-ui";
import { createContext, type ReactNode, useContext, useState } from "react";

const TABS = ["Notes", "Prerequisites", "Resources"] as const;
type TabName = (typeof TABS)[number];

const OpenTabContext = createContext<{
  asTabs: boolean;
  open: TabName;
  setOpen: (name: TabName) => void;
} | null>(null);

function useOpenTab() {
  const tabs = useContext(OpenTabContext);
  if (!tabs) throw new Error("Topic tabs need TopicTabs around them.");
  return tabs;
}

/**
 * Wraps a topic's page, whose parts are tabs on phones and all visible on wider
 * screens. Put `TopicTabList` and each `TopicTab` anywhere inside.
 */
export function TopicTabs({
  asTabs,
  className,
  children,
}: {
  asTabs: boolean;
  className: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState<TabName>("Notes");
  return (
    <OpenTabContext value={{ asTabs, open, setOpen }}>
      <Tabs.Root
        value={open}
        onValueChange={(value) => {
          const name = TABS.find((tab) => tab === value);
          if (name) setOpen(name);
        }}
        className={className}
      >
        {children}
      </Tabs.Root>
    </OpenTabContext>
  );
}

/** The row of tabs. Only shows on phones. */
export function TopicTabList() {
  const { asTabs, setOpen } = useOpenTab();
  if (!asTabs) return null;
  return (
    <Tabs.List aria-label="Topic sections" className="flex gap-6">
      {TABS.map((name) => (
        <Tabs.Trigger
          key={name}
          value={name}
          // Radix would move focus here on a tap, and that shows the outline
          // meant for keyboards. So a tap opens the tab without it.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setOpen(name)}
          className="h-11 cursor-pointer border-b-2 border-transparent text-sm font-medium text-sub data-[state=active]:border-fg data-[state=active]:font-semibold data-[state=active]:text-fg"
        >
          {name}
        </Tabs.Trigger>
      ))}
    </Tabs.List>
  );
}

/**
 * One part of the page. A closed tab is only hidden, so changing tabs or turning
 * a phone sideways never closes an open form or loses a note's undo history.
 */
export function TopicTab({
  name,
  children,
}: {
  name: TabName;
  children: ReactNode;
}) {
  const { asTabs, open } = useOpenTab();
  return (
    <Tabs.Content
      value={name}
      forceMount
      hidden={asTabs && name !== open}
      className="flex flex-col gap-6 @4xl:gap-8"
      // Without tabs, this is an ordinary part of the page.
      {...(!asTabs && {
        role: undefined,
        tabIndex: undefined,
        "aria-labelledby": undefined,
      })}
    >
      {children}
    </Tabs.Content>
  );
}
