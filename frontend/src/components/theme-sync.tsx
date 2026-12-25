"use client";

import { useEffect } from "react";
import { subscribeToTheme } from "@/lib/theme";

/** Follows a theme chosen in another tab, even while no menu is open. */
export function ThemeSync() {
  useEffect(() => subscribeToTheme(() => {}), []);
  return null;
}
