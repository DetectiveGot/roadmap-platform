import Link from "next/link";

/** The bottom of the pages that anyone can open. */
export function Footer() {
  return (
    <footer className="flex items-center justify-between pt-18 pb-10 text-sm md:pt-35 md:pb-13">
      <p className="font-semibold text-brand">Roadmap</p>
      {/* Taller than it looks, so it is easy to press on a phone. */}
      <Link
        href="/privacy"
        className="-my-3 flex h-11 items-center text-sub hover:text-fg"
      >
        Privacy
      </Link>
    </footer>
  );
}
