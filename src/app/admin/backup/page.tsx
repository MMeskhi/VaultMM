import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { database } from "@/db/connection";
import { albums } from "@/db/schema";
import { hosted, isOwner } from "../access";
import { Restore } from "./restore";

export const metadata = {
  title: "Backups · VaultMM",
  robots: { index: false },
};
export default async function Backups() {
  if (!(await isOwner())) {
    if (hosted) redirect("/admin/login");
    notFound();
  }
  const count = await (await database()).$count(albums);
  return (
    <main className="workbench mx-auto max-w-3xl px-5 pb-20 sm:px-10">
      <header className="flex items-center justify-between gap-4 border-b border-rule py-6">
        <Link href="/admin" className="font-medium hover:text-focus">
          ← My albums
        </Link>
        <span className="label">
          {hosted ? "Catalog" : "Local catalog"} · {count}{" "}
          {count === 1 ? "copy" : "copies"}
        </span>
      </header>
      <p className="folio mt-10 mb-6">
        <b>Admin</b> Data management
      </p>
      <h1 className="title mb-5">
        Collection <em>backups</em>
      </h1>
      <p className="mb-8 max-w-xl text-muted">
        Keep a copy of every saved album, including drafts, tracklists, artwork
        sources and private notes. Unsaved browser edits and original camera
        files stay on your device.
      </p>
      <aside className="mb-8 border-l-2 border-signal bg-signal/8 px-4 py-3 text-sm">
        These downloads include private purchase details and are unencrypted.
        Store them somewhere safe.
      </aside>
      {count > 0 && (
        <>
          <section className="border-t border-rule py-7">
            <h2 className="font-display text-4xl tracking-tight">
              Full backup
            </h2>
            <p className="mb-5 mt-2 text-sm text-muted">
              The ZIP includes your catalog, saved photos and checksums for
              restore. Larger collections take longer to download.
            </p>
            <a
              download
              className="inline-block bg-primary px-6 py-3 text-paper hover:bg-focus"
              href="/admin/backup/files?format=zip"
            >
              Download ZIP ↓
            </a>
          </section>
          <section className="border-t border-rule py-7">
            <h2 className="font-display text-4xl tracking-tight">Data only</h2>
            <p className="mt-2 text-sm text-muted">
              CSV gives you a spreadsheet row per copy. JSON includes complete
              tracklists and photo references. Neither contains photos.
            </p>
            <div className="mt-3 flex gap-6 text-sm font-medium">
              <a
                className="py-3 underline"
                download
                href="/admin/backup/files?format=csv"
              >
                Download CSV ↓
              </a>
              <a
                className="py-3 underline"
                download
                href="/admin/backup/files?format=json"
              >
                Download JSON ↓
              </a>
            </div>
          </section>
        </>
      )}
      <section className="border-t border-rule py-7">
        <h2 className="font-display text-4xl tracking-tight">
          Restore from ZIP
        </h2>
        <p className="mb-4 mt-2 text-sm text-muted">
          Check a VaultMM ZIP here before relying on it. Restoring requires an
          empty catalog and preserves each copy’s original draft or published
          status.
        </p>
        <Restore empty={!count} />
      </section>
    </main>
  );
}
