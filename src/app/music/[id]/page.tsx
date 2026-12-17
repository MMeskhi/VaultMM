import Image from "next/image";
import { notFound } from "next/navigation";
import { spineDetails } from "@/components/player/spine";
import { SpinePreview } from "@/components/player/spine-preview";
import { Viewer } from "@/components/player/viewer";
import { getAlbum } from "@/db/catalog";

export default async function AlbumPage({ params }: PageProps<"/music/[id]">) {
  const album = await getAlbum((await params).id);
  if (!album) notFound();
  const cover = album.artwork.find((photo) => photo.role === "Front");
  return (
    <main className="wrap-anywhere">
      <Viewer
        key={album.id}
        copy={{
          ...spineDetails(album),
          discNames: album.discs.map((disc) => disc.name),
          artwork: album.artwork,
        }}
      />
      <div className="mx-auto grid max-w-[86rem] gap-10 px-margin py-10 md:grid-cols-[2fr_3fr] md:gap-16 md:py-14">
        <section aria-label="Release and artwork">
          <h2 className="font-display text-3xl">Release details</h2>
          <SpinePreview
            details={spineDetails(album)}
            count={album.discs.length}
            artwork={album.artwork}
          />
          <div className="mt-5 grid grid-cols-3 gap-4 sm:grid-cols-4">
            {[...album.artwork]
              .sort((a, b) => Number(b === cover) - Number(a === cover))
              .map((photo) => (
                <a
                  key={photo.id}
                  className="hover:text-focus"
                  href={`/artwork/${photo.id}`}
                >
                  <Image
                    unoptimized
                    src={`/artwork/${photo.id}?texture`}
                    width={180}
                    height={180}
                    className="mb-1 aspect-square w-full object-contain bg-ink/5"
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
                {disc.name
                  ? `${i + 1}. ${disc.name}`
                  : `${disc.format} ${i + 1}`}
              </h2>
              <ol className="pl-1">
                {Array.from(disc.tracks.entries(), ([index, track]) => (
                  <li
                    key={`track-${index + 1}`}
                    className="flex items-baseline gap-3 border-b border-rule py-2"
                  >
                    {!track.title.startsWith(`${index + 1}. `) && (
                      <span className="label text-muted">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                    )}
                    {track.title}
                    <span className="ml-auto shrink-0 tabular-nums text-muted">
                      {track.duration}
                    </span>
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
