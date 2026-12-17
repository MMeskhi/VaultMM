import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { listAlbums } from "@/db/catalog";

export const metadata = { title: "Music · VaultMM" };

export default async function Music() {
  await connection();
  const albums = await listAlbums();
  return (
    <main className="mx-auto max-w-page px-margin py-8">
      <Link href="/" className="font-semibold">
        ← VaultMM
      </Link>
      <div className="my-10 flex items-baseline justify-between border-b border-rule pb-6">
        <h1 className="title">Music</h1>
        <span className="label">
          {albums.length} {albums.length === 1 ? "album" : "albums"}
        </span>
      </div>
      {!albums.length && (
        <p className="text-muted">The first albums are being cataloged.</p>
      )}
      <div className="grid gap-gutter gap-y-10 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {albums.map((album) => (
          <Link
            key={album.id}
            href={`/music/${album.id}`}
            className="group wrap-anywhere"
          >
            <div className="relative mb-5 grid aspect-square place-items-center bg-ink/5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:-rotate-2">
              {album.cover ? (
                <Image
                  unoptimized
                  src={`/artwork/${album.cover}?texture`}
                  width={500}
                  height={500}
                  className="aspect-square w-full object-contain"
                  alt={`${album.title} cover`}
                />
              ) : (
                <span className="size-3/4 rounded-full border border-rule bg-paper ring-1 ring-inset ring-ink/10" />
              )}
              <span
                aria-hidden="true"
                className="absolute bottom-4 rounded-full bg-ink px-5 py-3 text-sm text-paper opacity-0 motion-safe:transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                Open album ↗
              </span>
            </div>
            <h2 className="font-display text-3xl leading-tight tracking-tight">
              {album.title}
            </h2>
            <p className="text-muted">{album.artist}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
