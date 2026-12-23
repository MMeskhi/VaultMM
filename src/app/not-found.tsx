import Link from "next/link";
import { ArchiveHeader } from "@/components/archive-header";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-page px-margin">
      <ArchiveHeader />
      <section className="py-20">
        <p className="folio mb-8">
          <b>404</b> VaultMM
        </p>
        <h1 className="title mb-8">
          Page <em>not found</em>
          <span className="text-signal">.</span>
        </h1>
        <Link
          href="/collection"
          className="inline-flex min-h-11 items-center bg-primary px-5 text-paper hover:bg-ink"
        >
          Browse collection →
        </Link>
      </section>
    </main>
  );
}
