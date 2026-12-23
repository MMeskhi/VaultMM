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
    <main className="mx-auto max-w-[76rem] px-5 pb-20 sm:px-10">
      <header className="flex flex-wrap gap-4 items-center justify-between border-b border-rule py-6">
        <Link href="/admin" className="text-xl font-semibold tracking-tight">
          VaultMM / Admin
        </Link>
        <Link href="/collection" className="ml-auto text-sm underline">
          View collection ↗
        </Link>
        <Link href="/admin/backup" className="text-sm underline">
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
            <button type="submit" className="text-sm underline">
              Sign out
            </button>
          </form>
        )}
      </header>
      <CatalogList items={items} hosted={hosted} pending={pending} />
    </main>
  );
}
