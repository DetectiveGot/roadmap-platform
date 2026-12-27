import { useSyncExternalStore } from "react";

// The same width as Tailwind's "max-md:".
const phoneWidth = () => window.matchMedia("(width < 48rem)");

export const isPhone = () => phoneWidth().matches;

/** Like `isPhone`, and follows the window when it changes size. */
export const useIsPhone = () =>
  useSyncExternalStore(
    (onChange) => {
      const width = phoneWidth();
      width.addEventListener("change", onChange);
      return () => width.removeEventListener("change", onChange);
    },
    isPhone,
    () => false,
  );
