import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAlbum } from "@/db/catalog";

export default async function AlbumPage({ params }: PageProps<"/music/[id]">) {
  const album = await getAlbum((await params).id);
  if (!album) notFound();
  const cover = album.artwork.find((photo) => photo.role === "Front");
  return (
    <main className="mx-auto max-w-6xl px-margin py-8 wrap-anywhere">
      <Link href="/music" className="font-semibold">
        ← Music
      </Link>
      <header className="my-10 border-b border-rule pb-6">
        <p className="label mb-4">{album.artist}</p>
        <h1 className="title">{album.title}</h1>
      </header>
      <div className="grid gap-10 md:grid-cols-2">
        <section aria-label="Artwork">
          <div className="grid grid-cols-2 gap-4">
            {[...album.artwork]
              .sort((a, b) => Number(b === cover) - Number(a === cover))
              .map((photo) => (
                <a
                  key={photo.id}
                  className={photo === cover ? "col-span-2" : ""}
                  href={`/artwork/${photo.id}`}
                >
                  <Image
                    unoptimized
                    src={`/artwork/${photo.id}`}
                    width={720}
                    height={720}
                    className="w-full h-auto"
                    alt={`${album.title} · ${photo.role}`}
                  />
                  <span className="label text-muted">{photo.role}</span>
                </a>
              ))}
          </div>
          <dl className="mt-6">
            {Object.entries({
              Packaging: album.packaging,
              Released: album.year,
              Edition: [album.editionYear, album.edition]
                .filter(Boolean)
                .join(" · "),
              Country: album.country,
              Genres: album.genres,
              Label: album.label,
              Catalog: album.catalogNumber,
              Barcode: album.barcode,
              Rating: album.rating && `${album.rating}/5`,
            }).map(
              ([key, value]) =>
                value && (
                  <div
                    key={key}
                    className="flex justify-between gap-4 border-t border-rule py-3"
                  >
                    <dt className="label">{key}</dt>
                    <dd>{value}</dd>
                  </div>
                ),
            )}
          </dl>
        </section>
        <section aria-label="Tracklist and review">
          {Array.from(album.discs.entries(), ([i, disc]) => (
            <div key={`disc-${i + 1}`} className="mb-8">
              <h2 className="mb-5 font-display text-3xl">
                {disc.format} {i + 1} {disc.name}
              </h2>
              <ol className="list-decimal pl-6 marker:text-muted">
                {Array.from(disc.tracks.entries(), ([index, track]) => (
                  <li
                    key={`track-${index + 1}`}
                    className="border-b border-rule py-2 pl-1"
                  >
                    <span className="float-right ml-3 tabular-nums text-muted">
                      {track.duration}
                    </span>
                    {track.title}
                  </li>
                ))}
              </ol>
            </div>
          ))}
          <p className="whitespace-pre-wrap leading-relaxed">{album.review}</p>
        </section>
      </div>
    </main>
  );
}
