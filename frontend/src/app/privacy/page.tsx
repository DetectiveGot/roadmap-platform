import type { Metadata } from "next";
import { PrivacyPage } from "@/features/landing/privacy-page";

export const metadata: Metadata = {
  title: "Privacy · Roadmap",
  description: "What Roadmap Platform saves about you, and why.",
};

/** Open to everyone, so it is outside the folder that checks the sign-in. */
export default function PrivacyRoute() {
  return <PrivacyPage />;
}
