import { Tabs } from "radix-ui";
import { type ReactNode, useState } from "react";

/**
 * Parts of a topic's page: tabs on phones, below each other on wider screens.
 * Every part stays on the page and is only hidden, so turning a phone sideways
 * never closes an open form.
 */
export function TopicTabs({
  asTabs,
  parts,
}: {
  asTabs: boolean;
  parts: { name: string; content: ReactNode }[];
}) {
  const [open, setOpen] = useState(parts[0].name);
  return (
    <Tabs.Root
      value={open}
      onValueChange={setOpen}
      className="flex flex-col gap-6 @4xl:gap-8"
    >
      {asTabs && (
        <Tabs.List aria-label="Topic sections" className="flex gap-6">
          {parts.map(({ name }) => (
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
      )}
      {parts.map(({ name, content }) => (
        <Tabs.Content
          key={name}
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
          {content}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
