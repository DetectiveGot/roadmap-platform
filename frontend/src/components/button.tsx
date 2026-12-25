import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** Exported so that a link can look like a button without being one. */
// Hover darkens on purpose: lightening drops the text below 4.5:1 in Dark.
export const buttonStyles = cva(
  `
    inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100 
    enabled:hover:scale-99 duration-200 enabled:active:scale-101
  `,
  {
    variants: {
      variant: {
        primary: "bg-action text-on-action",
        secondary: "bg-raised text-fg",
        danger: "bg-danger-fill text-on-danger",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonStyles>;

export function Button({
  className,
  variant,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonStyles({ variant }), className)}
      {...props}
    />
  );
}
