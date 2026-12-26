"use client";

import { useId, useSyncExternalStore } from "react";
import { getTheme, setTheme, subscribeToTheme, THEMES } from "@/lib/theme";

const LABELS = { system: "System", light: "Light", dark: "Dark" };

export function ThemePicker() {
  const name = useId();
  // The server cannot know the saved choice, so nothing is selected and the
  // choices are disabled until the browser has read it.
  const current = useSyncExternalStore(
    subscribeToTheme,
    getTheme,
    () => null,
  );

  return (
    <fieldset disabled={current === null}>
      <legend className="mb-2 text-sm font-medium text-muted">Theme</legend>
      <div className="flex gap-1">
        {THEMES.map((theme) => (
          <label
            key={theme}
            className="flex h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-sm has-checked:bg-raised has-checked:font-semibold"
          >
            <input
              type="radio"
              name={name}
              value={theme}
              checked={current === theme}
              onChange={() => setTheme(theme)}
              className="accent-action"
            />
            {LABELS[theme]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
