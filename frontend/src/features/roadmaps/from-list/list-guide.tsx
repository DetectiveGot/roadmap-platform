const EXPLANATIONS = [
  ["# Name", "The roadmap’s title. The line below it is the description."],
  ["- Name", "A topic. Add two spaces before the dash to make it a subtopic."],
  [": text", "A description, written after the name."],
  [
    "(needs: Name)",
    "A prerequisite: what to learn first. Use a name from the same group.",
  ],
];

/** How to write a list. */
export function ListGuide({ id }: { id?: string }) {
  return (
    <dl id={id} className="flex flex-col gap-3.5">
      {EXPLANATIONS.map(([code, meaning]) => (
        <div key={code} className="flex flex-col gap-0.5">
          <dt className="font-mono text-code leading-5.5">{code}</dt>
          <dd className="text-sm text-sub">{meaning}</dd>
        </div>
      ))}
    </dl>
  );
}
