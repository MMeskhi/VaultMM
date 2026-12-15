"use client";

import { useRef } from "react";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";

export function ArchiveInfo({ cdCount }: { cdCount: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button
        variant="text"
        aria-label="About the archive"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <span>
          About<span className="max-[23rem]:hidden"> the archive</span>
        </span>
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 18 18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d="M4 14L14 4M4 4H14V14" />
        </svg>
      </Button>
      <Dialog ref={dialog} label="About the archive">
        <article className="max-w-lg bg-paper p-7 sm:p-12">
          <p className="label mb-8">About the archive</p>

          <p className="leading-relaxed">
            VaultMM is where I keep track of the physical media on my shelves.
            I’m starting with my CDs and plan to add movies next.
          </p>
          <dl className="mt-8 divide-y divide-rule border-y border-rule">
            <div className="flex items-center justify-between gap-4 py-5">
              <dt>
                <span className="label mb-1 block text-muted">
                  Vol. 01 / Music
                </span>
                <span className="text-lg font-medium">Compact discs</span>
              </dt>
              <dd className="font-display text-5xl leading-none tabular-nums">
                {cdCount}
              </dd>
            </div>
          </dl>
        </article>
      </Dialog>
    </>
  );
}
