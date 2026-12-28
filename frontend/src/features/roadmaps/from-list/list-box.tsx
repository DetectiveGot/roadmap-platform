import { type RefObject, useState } from "react";
import { ListGuide } from "./list-guide";

const EXAMPLE = `# Machine learning
Learn the basics and build a first model.

- Mathematics: The basics you need first
  - Probability
  - Statistics (needs: Probability)
- ML fundamentals (needs: Mathematics)`;

/** Step 1: the text box. */
export function ListBox({
  text,
  onChange,
  box,
  showHelp,
  disabled,
}: {
  text: string;
  onChange: (text: string) => void;
  box: RefObject<HTMLTextAreaElement | null>;
  /** Not needed while step 2 still shows the guide. */
  showHelp: boolean;
  disabled: boolean;
}) {
  const [guideOpen, setGuideOpen] = useState(false);
  return (
    <fieldset
      disabled={disabled}
      className="flex min-w-0 flex-col gap-4 disabled:opacity-50"
    >
      <h2 className="text-lg font-semibold">
        <label htmlFor="list">1. Write or paste your list</label>
      </h2>
      <textarea
        id="list"
        ref={box}
        value={text}
        placeholder={EXAMPLE}
        autoComplete="off"
        autoCapitalize="off"
        onChange={(event) => onChange(event.target.value)}
        className="h-66 w-full resize-none rounded-md border border-edge bg-raised px-3.5 py-3 font-mono text-base -outline-offset-1 placeholder:text-muted sm:h-auto sm:max-h-160 sm:min-h-55 sm:field-sizing-content sm:text-code"
      />
      {showHelp && (
        <>
          <p className="text-sm text-muted">The topics update as you type.</p>
          <button
            type="button"
            aria-expanded={guideOpen}
            aria-controls="list-guide"
            className="-my-3 cursor-pointer self-start py-3 text-sm font-semibold text-link"
            onClick={() => setGuideOpen(!guideOpen)}
          >
            How to write a list
          </button>
          {guideOpen && <ListGuide id="list-guide" />}
        </>
      )}
    </fieldset>
  );
}

/** Selects a line, counted from 1, and moves it into view. */
export function goToLine(box: HTMLTextAreaElement, line: number) {
  const lines = box.value.split("\n");
  const start = lines.slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
  box.focus();
  box.setSelectionRange(start, start + (lines[line - 1] ?? "").length);

  // Browsers don't scroll to a selection, and long lines wrap. So measure how
  // tall the text above the line is, in a copy of the box that nobody sees.
  const copy = document.createElement("textarea");
  copy.className = box.className;
  copy.value = box.value.slice(0, start);
  copy.tabIndex = -1;
  copy.ariaHidden = "true";
  Object.assign(copy.style, {
    position: "absolute",
    visibility: "hidden",
    fieldSizing: "fixed",
    width: `${box.offsetWidth}px`,
    height: "0",
    minHeight: "0",
  });
  box.after(copy);
  const bottom = copy.scrollHeight;
  copy.remove();
  // Leave some lines above it, so its place in the list is clear.
  box.scrollTop = bottom - box.clientHeight / 2;
}
