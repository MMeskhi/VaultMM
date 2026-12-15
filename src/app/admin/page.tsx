import Link from "next/link";
import { notFound } from "next/navigation";
import { getAlbum, listAlbums } from "@/db/catalog";
import { requireLocalAdmin } from "./access";
import { Editor } from "./editor";

export const metadata = {
  title: "Catalog editor · VaultMM",
  robots: { index: false },
};

export default async function Admin({ searchParams }: PageProps<"/admin">) {
  await requireLocalAdmin();
  const { edit } = await searchParams;
  const current =
    typeof edit === "string" && edit !== "new"
      ? await getAlbum(edit, true)
      : undefined;
  if (edit && edit !== "new" && !current) notFound();
  const items = edit ? [] : await listAlbums(true);
  return (
    <main className="mx-auto max-w-5xl px-5 pb-20 sm:px-10">
      <header className="flex items-center justify-between border-b border-rule py-6">
        <Link href="/admin" className="text-xl font-semibold tracking-tight">
          VaultMM / Admin
        </Link>
        <Link href="/music" className="text-sm underline">
          View collection ↗
        </Link>
      </header>
      {edit ? (
        <Editor key={current?.id ?? "new"} entry={current} />
      ) : (
        <>
          <p className="label mt-14 mb-5">
            Local catalog · {items.length} entries
          </p>
          <div className="flex flex-wrap items-center justify-between gap-4 pb-8">
            <h1 className="title">
              My <em>albums</em>
            </h1>
            <Link
              className="rounded-full bg-ink px-6 py-3 text-paper"
              href="/admin?edit=new"
            >
              + Add album
            </Link>
          </div>
          {items.length === 0 && (
            <p className="border-t border-rule py-8 text-muted">
              Start with one CD. You can save a draft with just the artist and
              title.
            </p>
          )}
          {items.map((album) => (
            <Link
              href={`/admin?edit=${album.id}`}
              key={album.id}
              className="flex items-center gap-4 border-t border-rule py-5 hover:text-focus"
            >
              <span className="flex-1 wrap-anywhere">
                <strong>{album.title}</strong>
                <br />
                {album.artist}
              </span>
              <span className="label">
                {album.published ? "Published" : "Draft"} ↗
              </span>
            </Link>
          ))}
        </>
      )}
    </main>
  );
}
