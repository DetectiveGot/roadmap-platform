import Link from "next/link";
import type { ReactNode } from "react";
import { Dots } from "@/components/dots";
import { Footer } from "./footer";

const CONTACT_EMAIL = "roadmap.platform.app@gmail.com";

/**
 * Says what the app saves about people. Google also links to this page.
 * Update the text and its date when the app starts to save something else.
 */
export function PrivacyPage() {
  return (
    <div className="relative">
      <div className="absolute inset-x-0 top-0 h-219">
        <Dots />
      </div>
      <div className="relative mx-auto max-w-310 px-5 pt-3 md:pt-5">
        <header className="flex h-11 items-center md:h-10">
          <Link
            href="/"
            className="flex h-11 items-center text-lg font-semibold text-brand"
          >
            Roadmap
          </Link>
        </header>
        <main>
          <h1 className="mt-13 text-5xl font-semibold tracking-heading md:mt-20 md:text-closing">
            Privacy
          </h1>
          <p className="mt-3 max-w-160 text-lg text-sub md:mt-4.5 md:text-lg/7">
            Roadmap Platform is a personal portfolio project. This page explains
            what it saves about you and why.
          </p>
          <p className="mt-3 mb-10 text-sm text-sub md:mt-4.5 md:mb-16">
            Last updated: <time dateTime="2026-12-29">29 December 2026</time>
          </p>
          <Part title="What we save">
            <ul className="list-disc space-y-1 pl-6">
              <li>
                From Google: your name, email address and Google account ID. We
                never see your Google password.
              </li>
              <li>
                What you add: your roadmaps, topics, progress, notes and links.
              </li>
              <li>Sign-in records, such as when you signed in.</li>
            </ul>
          </Part>
          <Part title="Why we save it">
            To sign you in and show you your own work. We don’t sell your
            information, show ads or use tracking tools.
          </Part>
          <Part title="Cookies and your browser">
            We use cookies only to sign you in and keep you signed in. Your
            browser also remembers settings such as Light or Dark, and may keep
            a note you haven’t saved yet.
          </Part>
          <Part title="Where it’s kept">
            The app runs on Vercel, and its database is on Neon. These companies
            process your information so that the app can work. Vercel may also
            keep technical records, such as IP addresses.
          </Part>
          <Part title="Asking an AI">
            If you use Ask AI, your browser opens ChatGPT or Claude with a
            question. It includes your roadmap’s title, the topic, related
            topics and what you’ve learned, but not your notes. What happens to
            it there follows that company’s own privacy policy.
          </Part>
          <Part title="Deleting your information">
            You can delete your roadmaps, topics, notes and links in the app. To
            delete your account and everything in it, email us at{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="wrap-anywhere text-fg underline underline-offset-2"
            >
              {CONTACT_EMAIL}
            </a>
            . Copies in database backups may stay for a short time.
          </Part>
        </main>
        <Footer />
      </div>
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t border-line py-7 text-lg md:flex-row md:gap-10 md:py-9 md:text-lg/7">
      <h2 className="font-semibold md:w-80 md:shrink-0">{title}</h2>
      <div className="max-w-160 text-sub">{children}</div>
    </section>
  );
}
