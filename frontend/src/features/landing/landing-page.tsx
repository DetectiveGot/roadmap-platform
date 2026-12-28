import { buttonStyles } from "@/components/button";
import { Dots } from "@/components/dots";
import { GOOGLE_SIGN_IN_URL } from "@/lib/api/session";
import { cn } from "@/lib/cn";
import { EXAMPLE_LIST } from "./example-list";
import { ExampleRoadmap } from "./example-roadmap";
import { ExampleTopic } from "./example-topic";
import { SignInError } from "./sign-in-error";

/** Explains the app to anyone who opens the site. */
export function LandingPage() {
  return (
    <div className="relative">
      <div className="absolute inset-x-0 top-0 h-219">
        <Dots />
      </div>
      <div className="relative mx-auto max-w-310 px-5">
        <header className="flex items-center justify-between pt-3 md:pt-5">
          <p className="text-lg font-semibold text-brand">Roadmap</p>
          <a
            href={GOOGLE_SIGN_IN_URL}
            className={cn(
              buttonStyles({ variant: "secondary" }),
              "border border-outline max-md:h-11",
            )}
          >
            Sign in
          </a>
        </header>
        <main>
          <Introduction />
          <Notes />
          <FromList />
          <LastStep />
        </main>
        <footer className="pt-18 pb-10 md:pt-35 md:pb-13">
          <p className="text-sm font-semibold text-brand">Roadmap</p>
        </footer>
      </div>
    </div>
  );
}

function Introduction() {
  return (
    <section>
      <h1 className="mt-13 text-hero-sm font-semibold tracking-heading md:mt-20 md:text-hero">
        See what to learn first.
      </h1>
      <p className="mt-4 mb-6 max-w-140 text-lg/7 text-sub md:mb-7 md:text-xl">
        Break a big goal into topics, set what each one needs, and keep your
        notes beside them.
      </p>
      <SignInError />
      <SignInLink />
      <div className="mt-14 lg:mt-33">
        <ExampleRoadmap />
      </div>
    </section>
  );
}

const sectionTitle = "text-section-sm font-semibold tracking-heading md:text-5xl";
const sectionText = "mt-3 text-lg text-sub md:mt-4.5 md:text-lg/7";

function Notes() {
  return (
    <section className="mt-22 flex flex-col justify-between gap-7 lg:mt-44.5 lg:flex-row lg:gap-20">
      <div className="lg:w-90 lg:shrink-0 lg:pt-32.5">
        <h2 className={sectionTitle}>Keep your notes with the topic</h2>
        <p className={sectionText}>
          Write in Markdown, with math and links. Your notes are saved while you
          write, next to what the topic needs.
        </p>
      </div>
      <div className="lg:max-w-190 lg:flex-1">
        <ExampleTopic />
      </div>
    </section>
  );
}

function FromList() {
  return (
    <section className="mt-20 flex flex-col justify-between gap-7 lg:mt-31 lg:flex-row-reverse lg:gap-25">
      <div className="lg:w-100 lg:shrink-0 lg:pt-27">
        <h2 className={sectionTitle}>Turn a list into a roadmap</h2>
        <p className={sectionText}>
          Write your topics as plain text, or ask an AI chat to write them for
          you. This list makes the{" "}
          {/* Smaller screens show only a part of it at the top. */}
          <span className="lg:hidden">robot roadmap.</span>
          <span className="max-lg:hidden">roadmap at the top of this page.</span>
        </p>
      </div>
      <div className="rounded-xl border border-line bg-panel px-5 py-6 font-mono text-sm/7 md:px-9 md:py-10 md:text-base/8 lg:max-w-170 lg:flex-1">
        {EXAMPLE_LIST.split("\n").map((line, index) => (
          // A line that is too long continues under its own text.
          <p key={index} className="min-h-lh pl-[2ch] -indent-[2ch]">
            {line}
          </p>
        ))}
      </div>
    </section>
  );
}

function LastStep() {
  return (
    <section className="mt-20 border-t border-line pt-16 md:mt-35 md:pt-22">
      <h2 className="mb-6 text-5xl font-semibold tracking-heading md:mb-9 md:text-closing">
        What do you want to learn?
      </h2>
      <SignInLink />
    </section>
  );
}

function SignInLink() {
  return (
    <a
      href={GOOGLE_SIGN_IN_URL}
      className={cn(buttonStyles(), "h-12 max-md:w-full md:w-55")}
    >
      Continue with Google
    </a>
  );
}
