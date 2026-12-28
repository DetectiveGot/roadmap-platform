import Link from "next/link";
import type { ReactNode } from "react";
import { Button, buttonStyles } from "@/components/button";
import { ErrorMessage, Notice } from "@/components/message";
import { errorMessage, isMissing, isUnconfirmed } from "@/lib/api/errors";

/** Replaces a roadmap's page when it is gone, or when it could not load. */
export function RoadmapErrorPage({
  topBar,
  error,
  onRetry,
}: {
  topBar: ReactNode;
  error: unknown;
  onRetry: () => void;
}) {
  return (
    <>
      {topBar}
      <main className="mx-auto max-w-4xl px-4 py-5 sm:py-10">
        {isMissing(error) ? (
          <ErrorMessage
            title="This page isn’t available"
            description="It may have been deleted, or it belongs to another account."
          >
            <Link href="/roadmaps" className={buttonStyles()}>
              Go to my roadmaps
            </Link>
          </ErrorMessage>
        ) : (
          <ErrorMessage
            title="This roadmap didn’t load"
            description={errorMessage(error)}
          >
            <Button onClick={onRetry}>Try again</Button>
          </ErrorMessage>
        )}
      </main>
    </>
  );
}

/** Shown beside a roadmap that loaded before, but could not be refreshed. */
export function OutdatedNotice({
  error,
  isRetrying,
  onRetry,
}: {
  error: unknown;
  isRetrying: boolean;
  onRetry: () => void;
}) {
  return (
    <Notice
      role="none"
      title="This roadmap may be out of date"
      description={
        isUnconfirmed(error)
          ? "Check your connection, then try again."
          : errorMessage(error)
      }
      className="items-center border border-outline bg-panel"
    >
      <Button
        variant="secondary"
        className="h-11 md:h-10"
        disabled={isRetrying}
        onClick={onRetry}
      >
        Try again
      </Button>
    </Notice>
  );
}
