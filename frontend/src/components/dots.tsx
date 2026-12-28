/** The dotted background of the graph. Its parent needs `relative`. */
export function Dots() {
  return (
    <svg aria-hidden className="absolute inset-0 size-full">
      <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse">
        <circle cx="12" cy="12" r="1" className="fill-line" />
      </pattern>
      <rect width="100%" height="100%" fill="url(#dots)" />
    </svg>
  );
}
