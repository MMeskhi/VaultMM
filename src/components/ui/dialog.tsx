"use client";

import type { ReactNode, Ref } from "react";
import { Button } from "./button";

type DialogProps = {
  ref: Ref<HTMLDialogElement>;
  label: string;
  closeLabel?: string;
  children: ReactNode;
};

export function Dialog({
  ref,
  label,
  closeLabel = "Close",
  children,
}: DialogProps) {
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className="max-h-[94svh] max-w-[94vw] p-3"
    >
      {children}
      <form method="dialog" className="mt-6 text-center">
        <Button type="submit" variant="light">
          {closeLabel}
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M3 3l10 10M13 3L3 13" />
          </svg>
        </Button>
      </form>
    </dialog>
  );
}
