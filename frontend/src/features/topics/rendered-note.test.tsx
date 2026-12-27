import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { RenderedNote } from "./rendered-note";

afterEach(cleanup);

const show = (text: string) => render(<RenderedNote text={text} />).container;

test("shows headings below the page's own", () => {
  show("# One\n\n## Two\n\n###### Six");
  expect(screen.getByRole("heading", { name: "One", level: 3 })).toBeDefined();
  expect(screen.getByRole("heading", { name: "Two", level: 4 })).toBeDefined();
  expect(screen.getByRole("heading", { name: "Six", level: 6 })).toBeDefined();
});

test("shows lists, tables and code", () => {
  const note = show(
    "3. three\n4. four\n\n- [x] done\n\n| a | b |\n| - | -: |\n| 1 | 2 |\n\n```js\nlet a;\n```",
  );
  expect(note.querySelector("ol")?.start).toBe(3);
  expect(screen.getByRole("checkbox")).toHaveProperty("checked", true);
  const table = within(screen.getByRole("table"));
  expect(table.getAllByRole("columnheader")).toHaveLength(2);
  expect(table.getByRole("cell", { name: "2" }).style.textAlign).toBe("right");
  expect(note.querySelector("pre")?.textContent).toBe("let a;\n");
});

test("opens web links in a new tab, without telling the site where from", () => {
  show("[guide](https://example.org) and [mail](mailto:a@example.org)");
  const link = screen.getByRole("link", { name: /guide/ });
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  expect(screen.getByRole("link", { name: "mail" }).getAttribute("target")).toBeNull();
});

test.each([
  "[x](javascript:alert(1))",
  "[x](JaVaScRiPt:alert(1))",
  "[x](java&#10;script:alert(1))",
  "[x](data:text/html,hi)",
  "[x](//example.org)",
  "[x](/roadmaps)",
  "[x](ftp://example.org)",
  "$\\href{javascript:alert(1)}{x}$",
  "$\\href{https://example.org}{x}$",
])("does not make a link from %s", (text) => {
  expect(show(text).querySelector("a, [href]")).toBeNull();
});

test("shows HTML as text instead of running it", () => {
  const text = '<script>x</script> <img src="x" onerror="y"> <b>hi</b>';
  const note = show(text);
  expect(note.textContent).toBe(text);
  expect(note.querySelector("script, img, b")).toBeNull();
  expect(show("A List<String> here").textContent).toBe("A List<String> here");
  expect(show("$\\htmlClass{fixed}{x}$").querySelector(".fixed")).toBeNull();
});

test("shows a picture's description and never loads it", () => {
  const note = show("![a cat](https://example.org/cat.png)");
  expect(note.textContent).toBe("a cat");
  expect(note.querySelector("img")).toBeNull();
});

const blocks = (note: Element) => note.querySelectorAll(".katex-display").length;

test("$$ is a block, also on one line, and $ stays inside the text", () => {
  expect(blocks(show("$$\\hat{y} = wx + b$$"))).toBe(1);
  expect(blocks(show("$$\ny = x\n$$"))).toBe(1);
  const inline = show("so $x^2$ grows");
  expect(blocks(inline)).toBe(0);
  expect(inline.querySelectorAll(".katex")).toHaveLength(1);
});

test("a formula with a mistake shows what was typed", () => {
  expect(show("$$\\frac{1}{n$$").textContent).toBe("$$\\frac{1}{n$$");
  expect(show("so $\\frac{1}{n$ and $x$").textContent).toContain("so $\\frac{1}{n$ and");
  expect(show("$$\n\\frac{1}{n\n$$").textContent).toBe("$$\n\\frac{1}{n\n$$\n");
});

test("money is not math", () => {
  for (const text of ["It costs $5 and then $10 more", "$5/$6 each"]) {
    const note = show(text);
    expect(note.textContent).toBe(text);
    expect(note.querySelector(".katex")).toBeNull();
  }
});
