import { type ReactNode, useState } from "react";
import { Button } from "@/components/button";

/** Copies `text`, and says below the button whether it worked. */
export function CopyButton({
  text,
  copied,
  failed,
  className,
  beside,
  children,
}: {
  text: string;
  /** What to do next. */
  copied: string;
  /** Browsers can refuse, so this says how to copy it by hand. */
  failed: string;
  className?: string;
  /** Another control, to the right of the button. */
  beside?: ReactNode;
  children: ReactNode;
}) {
  const [result, setResult] = useState<{ text: string; message: string }>();

  async function copy() {
    let message = copied;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      message = failed;
    }
    setResult({ text, message });
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex w-full items-center gap-4">
        <Button variant="secondary" className={className} onClick={copy}>
          {children}
        </Button>
        {beside}
      </div>
      {/* Always present, because screen readers only announce changes inside it. */}
      <p role="status" className="text-sm text-sub empty:hidden">
        {/* An older message would be about text that has changed since. */}
        {result?.text === text && result.message}
      </p>
    </div>
  );
}
