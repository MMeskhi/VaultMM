import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { database, getAlbum, ownedCopies } from "@/db/catalog";
import { pendingCleanup } from "@/db/delete-albums";
import { authClient, hosted, isOwner } from "./access";
import { CatalogList } from "./catalog-list";
import { Editor } from "./editor";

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
      <CatalogList
        items={items}
        hosted={hosted}
        pending={hosted ? await pendingCleanup(await database()) : 0}
      />
    </main>
  );
}
