import Link from "next/link";
import { connection } from "next/server";
import { listAlbums } from "@/db/catalog";
import { Collection } from "./collection";

export const metadata = { title: "Music · VaultMM" };

export default async function Music() {
  await connection();
  const albums = await listAlbums();
  return (
    <main className="@container">
      <div className="mx-auto max-w-page px-margin pt-3 pb-8">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 font-medium hover:text-focus"
        >
          <span aria-hidden="true">←</span> VaultMM
        </Link>
        {albums.length ? (
          <Collection albums={albums} />
        ) : (
          <>
            <h1 className="title my-10">Music</h1>
            <p className="text-muted">The first albums are being cataloged.</p>
          </>
        )}
      </div>
    </main>
  );
}
