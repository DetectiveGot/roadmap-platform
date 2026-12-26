"use client";

import { useId, useSyncExternalStore } from "react";
import { MenuChoice, MenuChoices, MenuLabel } from "@/components/menu";
import { getTheme, setTheme, subscribeToTheme, THEMES } from "@/lib/theme";

const LABELS = { system: "System", light: "Light", dark: "Dark" };

/** The theme choices, for use inside a menu. */
export function ThemeMenu() {
  const labelId = useId();
  // Menus only open in the browser, so the server's value is never shown.
  const current = useSyncExternalStore(
    subscribeToTheme,
    getTheme,
    () => "system",
  );

  return (
    <>
      <MenuLabel id={labelId}>Theme</MenuLabel>
      <MenuChoices
        aria-labelledby={labelId}
        value={current}
        className="flex flex-col gap-0.5"
      >
        {THEMES.map((theme) => (
          <MenuChoice
            key={theme}
            value={theme}
            onChoose={() => setTheme(theme)}
          >
            {LABELS[theme]}
          </MenuChoice>
        ))}
      </MenuChoices>
    </>
  );
}
