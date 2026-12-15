import type { ComponentProps } from "react";

const variants = {
  primary:
    "rounded-full bg-ink text-paper px-6 py-3.5 gap-6 enabled:hover:bg-focus",
  text: "gap-2 enabled:hover:text-focus",
  light:
    "rounded-full bg-paper text-ink px-5 gap-3 enabled:hover:bg-ink enabled:hover:text-paper focus-visible:outline-paper",
};

type ButtonProps = ComponentProps<"button"> & {
  variant?: keyof typeof variants;
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-control items-center justify-center text-[0.9375rem] font-medium tracking-tight motion-safe:transition-colors ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
