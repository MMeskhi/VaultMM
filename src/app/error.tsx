"use client";
import { Button } from "@/components/ui/button";

export default function ArchiveError({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto max-w-page px-margin py-20">
      <p className="folio border-b border-ink pb-6 mb-10">
        <span className="mark text-2xl" aria-hidden="true" /> VaultMM
      </p>
      <h1 className="title mb-8">
        This page couldn’t <em>load</em>
        <span className="text-signal">.</span>
      </h1>
      <Button onClick={retry}>Try again ↻</Button>
    </main>
  );
}
