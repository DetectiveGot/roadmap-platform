import { useState } from "react";
import { CopyButton } from "@/components/copy-button";

/** Asks for the format that `readRoadmapList` reads. */
export const PROMPT = `I want to learn: [your topic]
It is for: [your goal]
I already know: [what you know]
Include or leave out: [anything special]

Make me a learning roadmap. Reply with only a code block, in the same format as this example:

# Home baking
Learn to bake bread, from simple loaves to sourdough.

- Basics: What you need before you start
  - Tools
  - Ingredients
  - Measuring by weight (needs: Tools, Ingredients)
- First loaves (needs: Basics)
  - Kneading
    - By hand
    - With a mixer
  - Simple white bread (needs: Kneading)
- Sourdough: Bread with wild yeast (needs: First loaves)

Rules:
- The example only shows the format. Don’t copy its topics or its size. Use as many topics as the subject needs.
- Use at most three levels, with two spaces for each level.
- Put the topics in a good order to learn them.
- “needs” means what to learn first. Only use names from the same group, written exactly the same.
- Don’t use commas or colons in names.
- Don’t add links or any other text.`;

/** A prompt to copy into an AI chat. Nothing is sent from here. */
export function AiHelper() {
  const [shown, setShown] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <h3 className="leading-5.5 font-semibold">Want an AI chat to write it?</h3>
      <p className="text-sm text-sub">
        Copy this prompt and fill in the blanks. Then paste the answer above.
      </p>
      <CopyButton
        text={PROMPT}
        copied="Copied. Paste it into your AI chat."
        failed="Your browser didn’t allow copying. You can select the prompt and copy it yourself."
        className="h-12 sm:h-10"
        beside={
          <button
            type="button"
            aria-expanded={shown}
            aria-controls="ai-prompt"
            className="cursor-pointer py-3 text-sm font-semibold text-link"
            onClick={() => setShown(!shown)}
          >
            {shown ? "Hide prompt" : "Show prompt"}
          </button>
        }
      >
        Copy prompt
      </CopyButton>
      {shown && (
        <p
          id="ai-prompt"
          className="rounded-lg bg-raised px-4 py-3.5 text-sm wrap-anywhere whitespace-pre-wrap text-sub"
        >
          {PROMPT}
        </p>
      )}
    </div>
  );
}
