import type { Metadata } from "next";
import { DM_Sans, Newsreader } from "next/font/google";
import type { ReactNode } from "react";
import { ThemeSync } from "@/components/theme-sync";
import { themeScript } from "@/lib/theme";
import "@/styles/globals.css";

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans" });

// Only used for reading notes, so it is not downloaded ahead of time.
const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  preload: false,
});

export const metadata: Metadata = {
  title: "Roadmap",
  description: "Plan what to learn, track progress and keep your notes.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The theme script changes <html> before React starts, which is expected.
    <html
      lang="en"
      className={`${dmSans.variable} ${newsreader.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans antialiased">
        <ThemeSync />
        {children}
      </body>
    </html>
  );
}
