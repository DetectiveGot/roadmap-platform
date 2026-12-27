"use client";

import { Check } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

/*
 * Radix handles the keyboard, focus and screen reader behaviour. On phones the
 * same menu opens as a sheet at the bottom, see globals.css.
 */
export const Menu = DropdownMenu.Root;
export const MenuTrigger = DropdownMenu.Trigger;
export const MenuChoices = DropdownMenu.RadioGroup;

export function MenuContent({
  className,
  align = "end",
  onClosed,
  children,
}: {
  className?: string;
  /** Which edge of the button the menu lines up with. */
  align?: "start" | "end";
  /** Open a dialog here, so that closing it returns focus to the menu button. */
  onClosed?: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <DropdownMenu.Portal>
        <div className="fixed inset-0 z-20 bg-bg/75 sm:hidden" />
      </DropdownMenu.Portal>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          data-menu
          align={align}
          sideOffset={8}
          collisionPadding={8}
          onCloseAutoFocus={onClosed}
          className={cn(
            // Like dialogs, because a menu can open on top of one.
            "z-20 flex max-h-[85dvh] w-screen flex-col gap-0.5 overflow-y-auto rounded-t-xl border-line bg-panel px-2 pt-3 pb-7 sm:w-80 sm:rounded-xl sm:border sm:p-2",
            className,
          )}
        >
          <div className="mx-auto mb-2.5 h-1 w-9 shrink-0 rounded-sm bg-edge sm:hidden" />
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </>
  );
}

const itemStyles =
  "flex h-11 shrink-0 cursor-pointer items-center gap-2.5 rounded-md px-3 -outline-offset-2 data-disabled:cursor-default data-disabled:opacity-50 data-highlighted:bg-raised";

export function MenuItem({
  className,
  ...props
}: ComponentProps<typeof DropdownMenu.Item>) {
  return <DropdownMenu.Item className={cn(itemStyles, className)} {...props} />;
}

/** One option in `MenuChoices`. The menu stays open unless `closes` is set. */
export function MenuChoice({
  value,
  onChoose,
  closes = false,
  className,
  children,
}: {
  value: string;
  onChoose: () => void;
  closes?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <DropdownMenu.RadioItem
      value={value}
      onSelect={(event) => {
        if (!closes) event.preventDefault();
        onChoose();
      }}
      className={cn(
        itemStyles,
        "justify-between data-[state=checked]:bg-raised data-[state=checked]:font-semibold",
        className,
      )}
    >
      {children}
      <DropdownMenu.ItemIndicator>
        <Check aria-hidden className="size-4" />
      </DropdownMenu.ItemIndicator>
    </DropdownMenu.RadioItem>
  );
}

export function MenuLabel(props: ComponentProps<typeof DropdownMenu.Label>) {
  return (
    <DropdownMenu.Label
      className="px-3 pt-3 pb-1 text-sm font-medium text-muted"
      {...props}
    />
  );
}

export function MenuDivider() {
  return <DropdownMenu.Separator className="h-px shrink-0 bg-line" />;
}
