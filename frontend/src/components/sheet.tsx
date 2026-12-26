"use client";

import { Dialog as RadixDialog } from "radix-ui";
import type { ReactNode } from "react";

/** A panel at the bottom of the screen on phones, for looking something up. */
export function Sheet({
  title,
  action,
  trigger,
  open,
  onOpenChange,
  children,
}: {
  title: string;
  /** A button beside the title. */
  action?: ReactNode;
  /** The button that opens it. Focus returns there after closing. */
  trigger: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-20 bg-bg/75" />
        <RadixDialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-20 flex h-[70dvh] flex-col rounded-t-xl border-t border-outline bg-panel pt-3"
        >
          <div className="mx-auto h-1 w-9 shrink-0 rounded-sm bg-edge" />
          <div className="flex items-center justify-between px-5 py-3">
            <RadixDialog.Title className="text-xl font-semibold">
              {title}
            </RadixDialog.Title>
            {action}
          </div>
          <div className="flex-1 overflow-y-auto px-3 pb-7">{children}</div>
          {/* For keyboards and screen readers. Everyone else taps outside. */}
          <RadixDialog.Close className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:top-5 focus-visible:right-5 focus-visible:rounded-md focus-visible:bg-raised focus-visible:px-3 focus-visible:py-2 focus-visible:text-sm focus-visible:font-semibold">
            Close
          </RadixDialog.Close>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
