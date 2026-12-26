import { Button } from "@/components/button";
import { ThemePicker } from "@/components/theme-picker";

// Temporary page for checking the setup. Step 3 replaces it with sign-in.
const swatches = [
  ["bg", "bg-bg"],
  ["panel", "bg-panel"],
  ["raised", "bg-raised"],
  ["line", "bg-line"],
  ["edge", "bg-edge"],
  ["fg", "bg-fg"],
  ["sub", "bg-sub"],
  ["muted", "bg-muted"],
  ["action", "bg-action"],
  ["on-action", "bg-on-action"],
  ["link", "bg-link"],
  ["done", "bg-done"],
  ["brand", "bg-brand"],
  ["track", "bg-track"],
  ["danger", "bg-danger"],
  ["danger-fill", "bg-danger-fill"],
  ["on-danger", "bg-on-danger"],
] as const;

export default function SetupCheckPage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-10">
      <header className="flex flex-col gap-1">
        <p className="text-lg font-semibold text-brand">Roadmap</p>
        <h1 className="text-4xl font-semibold">Setup check</h1>
      </header>

      <section className="rounded-xl bg-panel p-6">
        <ThemePicker />
      </section>

      <section className="flex flex-col gap-4 rounded-xl bg-panel p-6">
        <h2 className="text-xl font-semibold">Text</h2>
        <p>Main text in DM Sans.</p>
        <p className="text-sub">Supporting text.</p>
        <p className="text-sm text-muted">Quiet text, such as dates.</p>
        <p className="text-danger">Error text.</p>
        <p className="font-serif text-lg">
          Notes use Newsreader, <em>including italics</em>.
        </p>
      </section>

      <section className="flex flex-col gap-4 rounded-xl bg-panel p-6">
        <h2 className="text-xl font-semibold">Buttons</h2>
        <div className="flex flex-wrap gap-3">
          <Button>Create roadmap</Button>
          <Button variant="secondary">Open roadmap</Button>
          <Button variant="danger">Delete roadmap</Button>
          <Button disabled>Unavailable</Button>
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-xl bg-panel p-6">
        <h2 className="text-xl font-semibold">Colours</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {swatches.map(([name, background]) => (
            <li key={name} className="flex items-center gap-3 text-sm">
              <span
                className={`size-10 rounded-md border border-edge ${background}`}
              />
              {name}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
