import Link from "next/link";
import { AccountMenu } from "@/features/auth/account-menu";

/** Every page adds this itself, because the desktop graph does without it. */
export function TopBar() {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between pr-3.5 pl-5 sm:pr-4 sm:pl-6">
      <Link href="/roadmaps" className="text-lg font-semibold text-brand">
        Roadmap
      </Link>
      <AccountMenu />
    </header>
  );
}
