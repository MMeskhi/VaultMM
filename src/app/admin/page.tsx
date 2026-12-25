import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { dashboardCopies, getAlbum, ownedCopies } from "@/db/catalog";
import { database } from "@/db/connection";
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
  if (edit) {
    if (typeof edit !== "string") notFound();
    const [current, copies] = await Promise.all([
      edit === "new" ? undefined : getAlbum(edit, true),
      ownedCopies(),
    ]);
    if (edit !== "new" && !current) notFound();
    return (
      <Editor
        key={current?.id ?? "new"}
        entry={current}
        hosted={hosted}
        copies={copies}
      />
    );
  }
  const [items, pending] = await Promise.all([
    dashboardCopies(),
    hosted ? database().then(pendingCleanup) : 0,
  ]);
  return (
    <main className="workbench mx-auto max-w-[76rem] px-5 pb-20 sm:px-10">
      <header className="flex flex-wrap gap-x-5 gap-y-0 items-center justify-between border-b border-ink py-2 sm:py-4">
        <Link
          href="/admin"
          className="wordmark flex items-center gap-2 min-h-11 max-sm:w-full"
        >
          <span className="mark" aria-hidden="true" /> VaultMM{" "}
          <span className="label ml-2 border-l border-keyline pl-3 text-muted">
            Admin
          </span>
        </Link>
        <Link
          href="/collection"
          className="sm:ml-auto inline-flex min-h-11 items-center text-sm font-medium hover:text-focus"
        >
          View collection ↗
        </Link>
        <Link
          href="/admin/backup"
          className="inline-flex min-h-11 items-center text-sm font-medium hover:text-focus"
        >
          Backups
        </Link>
        {hosted && (
          <form
            action={async () => {
              "use server";
              await authClient().api.signOut({ headers: await headers() });
              redirect("/admin/login");
            }}
          >
            <button type="submit" className="min-h-11 text-sm underline">
              Sign out
            </button>
          </form>
        )}
      </header>
      <CatalogList items={items} hosted={hosted} pending={pending} />
    </main>
  );
}
