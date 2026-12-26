"use client";

import { CircleCheck } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";

const VISIBLE_MS = 5_000;

const ConfirmationContext = createContext<((text: string) => void) | null>(null);

/** Returns a function that shows a short message, such as "Botany deleted". */
export function useConfirmation() {
  const confirm = useContext(ConfirmationContext);
  if (!confirm) {
    throw new Error("useConfirmation needs a ConfirmationProvider around it.");
  }
  return confirm;
}

/** Sits above the pages, so the message stays while moving to another one. */
export function ConfirmationProvider({ children }: { children: ReactNode }) {
  // An object, so that showing the same text again restarts the time.
  const [message, setMessage] = useState<{ text: string } | null>(null);
  const [confirm] = useState(() => (text: string) => setMessage({ text }));

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <ConfirmationContext value={confirm}>
      {children}
      {/* Always present, because screen readers only announce changes inside it. */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-6 z-10 flex justify-center"
      >
        {message && (
          <p className="flex items-center gap-2.5 rounded-lg border border-edge bg-raised py-3 pr-4.5 pl-3.5 text-sm font-medium wrap-anywhere sm:border-outline">
            <CircleCheck aria-hidden className="size-4 shrink-0 text-done" />
            {message.text}
          </p>
        )}
      </div>
    </ConfirmationContext>
  );
}
