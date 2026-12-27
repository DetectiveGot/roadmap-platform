/** Rounds for display, but only shows 0% or 100% when it is exactly that. */
export function formatPercent(progress: number) {
  const rounded = Math.round(progress);
  if (rounded === 0 && progress > 0) return "1%";
  if (rounded === 100 && progress < 100) return "99%";
  return `${rounded}%`;
}

/** "A", "A and B", or "A, B and 2 more". */
export function listNames(names: string[]) {
  if (names.length <= 2) return names.join(" and ");
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

/** "today", "21 Dec", or "21 Dec 2025" for another year. */
export function formatDay(timestamp: string, now = new Date()) {
  const date = new Date(timestamp);
  if (date.toDateString() === now.toDateString()) return "today";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  }).format(date);
}
