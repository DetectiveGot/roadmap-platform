import katex, { type KatexOptions } from "katex";

/** Also used when the math is drawn, so both agree on what is a mistake. */
export const MATH_OPTIONS = {
  // Without a limit, one formula could cover the whole page.
  maxSize: 20,
  // Accept letters such as é or 数 without a warning in the console.
  strict: false,
} satisfies KatexOptions;

/** The parts of a parsed note that matter here. */
type MarkdownNode = {
  type: string;
  value?: string;
  children?: MarkdownNode[];
  data?: { hProperties?: Record<string, unknown> };
  position?: { start: { offset?: number }; end: { offset?: number } };
};

function hasMistake(formula: string) {
  try {
    katex.renderToString(formula, MATH_OPTIONS);
    return false;
  } catch {
    return true;
  }
}

/*
 * "$5 and $10" is money, not math. As on GitHub, math has no space just inside
 * its dollar signs, and no digit right after them.
 */
function isMoney(typed: string, next: string) {
  const inside = typed.slice(1, -1);
  return inside !== inside.trim() || /\d/.test(next);
}

function fixNode(node: MarkdownNode, note: string): MarkdownNode {
  if (node.children) {
    node.children = node.children.map((child) => fixNode(child, note));
    return node;
  }
  const formula = node.value ?? "";
  if (node.type === "math") {
    return hasMistake(formula)
      ? { type: "code", value: `$$\n${formula}\n$$` }
      : node;
  }
  if (node.type !== "inlineMath") return node;

  const end = node.position?.end.offset ?? 0;
  const typed = note.slice(node.position?.start.offset, end);
  const isBlock = typed.startsWith("$$");
  if (!isBlock && isMoney(typed, note.charAt(end))) {
    return { type: "text", value: typed };
  }
  if (hasMistake(formula)) return { type: "inlineCode", value: typed };
  if (isBlock) {
    node.data = {
      ...node.data,
      hProperties: { className: ["language-math", "math-display"] },
    };
  }
  return node;
}

/**
 * Use after remark-math. It shows $$…$$ on one line as a block, shows a formula
 * with a mistake as it was typed, and leaves money alone.
 */
export function fixMath() {
  return (tree: MarkdownNode, file: { toString(): string }) => {
    fixNode(tree, file.toString());
  };
}
