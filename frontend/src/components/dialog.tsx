"use client";

import { Dialog as RadixDialog } from "radix-ui";
import { type ReactNode, useState } from "react";

/**
 * A window over the page, or a sheet at the bottom on phones. Show it by
 * rendering it. Clicking outside does nothing, so a stray click never loses
 * what someone typed. While `busy`, Escape does nothing either.
 */
export function Dialog({
  title,
  subtitle,
  describedBy,
  busy = false,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  describedBy?: string;
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  // Radix only returns focus to its own trigger button, which we do not use.
  // If the opener is gone, such as after deleting its row, use the page heading.
  const [opener] = useState(() => document.activeElement);
  return (
    <RadixDialog.Root
      open
      onOpenChange={() => {
        if (!busy) onClose();
      }}
    >
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-20 bg-bg/75" />
        <RadixDialog.Content
          aria-describedby={describedBy}
          onInteractOutside={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const target = opener?.isConnected
              ? opener
              : document.querySelector("h1");
            if (target instanceof HTMLElement) target.focus();
          }}
          className="fixed inset-x-0 bottom-0 z-20 flex max-h-[90dvh] flex-col gap-6 overflow-y-auto rounded-t-xl border-t border-outline bg-panel px-5 pt-3 pb-7 sm:inset-0 sm:m-auto sm:h-fit sm:w-120 sm:rounded-xl sm:border sm:p-7"
        >
          <div className="mx-auto h-1 w-9 shrink-0 rounded-sm bg-edge sm:hidden" />
          <div className="flex flex-col gap-1 wrap-anywhere">
            <RadixDialog.Title className="text-xl font-semibold sm:text-2xl">
              {title}
            </RadixDialog.Title>
            {subtitle && <p className="text-sub">{subtitle}</p>}
          </div>
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

/** Put the main button last. Phones show it on top, at full width. */
export function DialogActions({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col-reverse gap-2 *:h-12 sm:flex-row sm:justify-end sm:*:h-10">
      {children}
    </div>
  );
}
