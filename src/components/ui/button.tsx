import type { ComponentProps } from "react";

const variants = {
  primary: "bg-primary text-paper px-5 py-3 gap-5 enabled:hover:bg-ink",
  text: "gap-2 enabled:hover:text-focus",
  light:
    "bg-paper text-ink px-5 gap-3 enabled:hover:bg-ink enabled:hover:text-paper focus-visible:outline-paper",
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
      className={`mechanism inline-flex min-h-control items-center justify-center text-[0.9375rem] font-medium tracking-tight motion-safe:transition-colors ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
