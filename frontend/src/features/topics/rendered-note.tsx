import "katex/dist/katex.min.css";
import { memo } from "react";
import Markdown, { type Components, type Options } from "react-markdown";
import rehypeKatex from "rehype-katex";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { fixMath, MATH_OPTIONS } from "@/lib/note-math";

/** Only what is listed here gets through. Anything else is removed. */
const allowed: typeof defaultSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    // The names that remark-math gives to formulas.
    code: [["className", /^language-./, "math-inline", "math-display"]],
  },
  protocols: { href: ["http", "https", "mailto"] },
};

const remarkPlugins: Options["remarkPlugins"] = [remarkGfm, remarkMath, fixMath];
// Math is drawn last, from text that is already clean. KaTeX itself refuses
// links and HTML inside a formula.
const rehypePlugins: Options["rehypePlugins"] = [
  [rehypeSanitize, allowed],
  [rehypeKatex, MATH_OPTIONS],
];

/** HTML is not supported, so it shows as typed. Otherwise it would disappear. */
const remarkRehypeOptions: Options["remarkRehypeOptions"] = {
  handlers: {
    html: (_state, node: { value: string }) => ({ type: "text", value: node.value }),
  },
};

/*
 * The page has the topic as its h1 and "Notes" as an h2, so the headings inside
 * a note start at h3.
 */
const components: Components = {
  h1: ({ children }) => (
    <h3 className="text-reading-xl font-medium md:text-3xl">{children}</h3>
  ),
  h2: ({ children }) => (
    <h4 className="text-2xl font-medium md:text-reading-xl">{children}</h4>
  ),
  h3: ({ children }) => (
    <h5 className="text-xl font-medium md:text-reading-lg">{children}</h5>
  ),
  h4: ({ children }) => <h6 className="font-semibold">{children}</h6>,
  h5: ({ children }) => <h6 className="font-semibold">{children}</h6>,
  h6: ({ children }) => <h6 className="font-semibold">{children}</h6>,
  ul: ({ className, children }) => (
    <ul
      className={
        className?.includes("contains-task-list") ? "list-none" : "list-disc pl-7"
      }
    >
      {children}
    </ul>
  ),
  ol: ({ start, children }) => (
    <ol start={start} className="list-decimal pl-7">
      {children}
    </ol>
  ),
  a: ({ href = "", children }) => {
    // Other addresses, such as "page.html", would lead somewhere in this app.
    if (!/^(https?|mailto):/i.test(href)) return <>{children}</>;
    const isEmail = /^mailto:/i.test(href);
    return (
      <a
        href={href}
        className="text-link underline underline-offset-2"
        {...(!isEmail && { target: "_blank", rel: "noopener noreferrer" })}
      >
        {children}
        {!isEmail && <span className="sr-only"> (opens in a new tab)</span>}
      </a>
    );
  },
  // Pictures are not supported, and loading one would tell its site who reads.
  img: ({ alt }) => <>{alt}</>,
  blockquote: ({ children }) => (
    <blockquote className="flex flex-col gap-4 border-l-2 border-edge pl-4 text-sub">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="border-line" />,
  code: ({ children }) => <code className="font-mono text-base">{children}</code>,
  pre: ({ children }) => (
    <pre className="overflow-x-auto rounded-md bg-raised px-5 py-4 *:text-code">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="overflow-x-auto font-sans text-sm">
      <table className="w-full">{children}</table>
    </div>
  ),
  th: ({ style, children }) => (
    <th
      style={style}
      className="border-b border-line py-2.5 pr-4 text-left font-semibold"
    >
      {children}
    </th>
  ),
  td: ({ style, children }) => (
    <td style={style} className="border-b border-line py-2.5 pr-4 align-top">
      {children}
    </td>
  ),
  // Everything inside a formula is a span. The outermost one gets a box.
  span: ({ className, style, children, "aria-hidden": hidden }) =>
    className === "katex-display" ? (
      <span className="block overflow-x-auto overflow-y-hidden rounded-md bg-raised p-5">
        <span className="katex-display my-0!">{children}</span>
      </span>
    ) : (
      <span className={className} style={style} aria-hidden={hidden}>
        {children}
      </span>
    ),
};

/** A note's Markdown as formatted text. Memoised, because drawing math is slow. */
export const RenderedNote = memo(function RenderedNote({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-4 font-serif text-lg/7 wrap-anywhere md:text-reading">
      <Markdown
        remarkPlugins={remarkPlugins}
        remarkRehypeOptions={remarkRehypeOptions}
        rehypePlugins={rehypePlugins}
        components={components}
      >
        {text}
      </Markdown>
    </div>
  );
});
