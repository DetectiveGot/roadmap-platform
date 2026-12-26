import { twMerge } from "tailwind-merge";

/** Joins class names. When two conflict, such as `px-2 px-4`, the last one wins. */
export const cn = twMerge;
