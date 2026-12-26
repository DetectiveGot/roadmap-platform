"use client";

import { type ReactNode, useRef, useState } from "react";
import type { TitleText } from "@/lib/title-text";
import { Button } from "./button";
import { Dialog, DialogActions } from "./dialog";
import { Notice } from "./message";
import { TextArea, TextField } from "./text-field";

/** The form for the title and description of a roadmap or a topic. */
export function TextFormDialog({
  title: heading,
  subtitle,
  initial,
  problem,
  submitLabel,
  closeLabel = "Cancel",
  busy,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  initial: TitleText;
  problem: { title: string; description: string } | null;
  submitLabel: string;
  closeLabel?: string;
  busy: boolean;
  onSubmit: (text: TitleText) => void;
  onClose: (text: TitleText) => void;
  /** Shown below the fields. */
  children?: ReactNode;
}) {
  const [text, setText] = useState(initial);
  const [titleMissing, setTitleMissing] = useState(false);
  const titleField = useRef<HTMLInputElement>(null);

  return (
    <Dialog
      title={heading}
      subtitle={subtitle}
      busy={busy}
      onClose={() => onClose(text)}
    >
      <form
        noValidate
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (busy) return;
          if (!text.title.trim()) {
            setTitleMissing(true);
            titleField.current?.focus();
            return;
          }
          onSubmit(text);
        }}
      >
        <div className="flex flex-col gap-5">
          {problem && <Notice {...problem} />}
          <TextField
            ref={titleField}
            label="Title"
            required
            disabled={busy}
            value={text.title}
            onChange={(title) => {
              setText({ ...text, title });
              setTitleMissing(false);
            }}
            error={titleMissing ? "Enter a title" : undefined}
          />
          <TextArea
            label="Description"
            disabled={busy}
            value={text.description}
            onChange={(description) => setText({ ...text, description })}
          />
          {children}
        </div>
        <DialogActions>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => onClose(text)}
          >
            {closeLabel}
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : submitLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
