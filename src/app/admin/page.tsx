import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAlbum, ownedCopies } from "@/db/catalog";
import { authClient, hosted, isOwner } from "./access";
import { editionLine } from "./duplicates";
import { Editor } from "./editor";
import { RecoveryLinks } from "./recovery-links";

export const metadata = {
  title: "Catalog editor · VaultMM",
  robots: { index: false },
};

export default async function Admin({ searchParams }: PageProps<"/admin">) {
  if (!(await isOwner())) {
    if (hosted) redirect("/admin/login");
    notFound();
  }
  const { edit } = await searchParams;
  const current =
    typeof edit === "string" && edit !== "new"
      ? await getAlbum(edit, true)
      : undefined;
  if (edit && edit !== "new" && !current) notFound();
  if (edit)
    return (
      <Editor
        key={current?.id ?? "new"}
        entry={current}
        hosted={hosted}
        copies={await ownedCopies()}
      />
    );
  const items = await ownedCopies();
  return (
    <main className="mx-auto max-w-5xl px-5 pb-20 sm:px-10">
      <header className="flex flex-wrap gap-4 items-center justify-between border-b border-rule py-6">
        <Link href="/admin" className="text-xl font-semibold tracking-tight">
          VaultMM / Admin
        </Link>
        <Link href="/music" className="text-sm underline">
          View collection ↗
        </Link>
        {hosted && (
          <form
            action={async () => {
              "use server";
              await authClient().api.signOut({ headers: await headers() });
              redirect("/admin/login");
            }}
          >
            <button type="submit" className="text-sm underline">
              Sign out
            </button>
          </form>
        )}
      </header>
      <p className="label mt-14 mb-5">
        {hosted ? "Catalog" : "Local catalog"} · {items.length} entries
      </p>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-8">
        <h1 className="title">
          My <em>albums</em>
        </h1>
        <a
          className="rounded-full bg-ink px-6 py-3 text-paper"
          href="/admin?edit=new"
        >
          + Add album
        </a>
      </div>
      <RecoveryLinks hosted={hosted} />
      {items.length === 0 && (
        <p className="border-t border-rule py-8 text-muted">
          Start with one CD. You can save a draft with just the artist and
          title.
        </p>
      )}
      {items.map((album) => (
        <a
          href={`/admin?edit=${album.id}`}
          key={album.id}
          className="flex items-center gap-4 border-t border-rule py-5 hover:text-focus"
        >
          <span className="flex-1 wrap-anywhere">
            <strong>{album.title}</strong>
            <br />
            {album.artist}
            <span className="block text-xs text-muted">
              {editionLine(album)}
            </span>
          </span>
          <span className="label">
            {album.published ? "Published" : "Draft"} ↗
          </span>
        </a>
      ))}
    </main>
  );
}
