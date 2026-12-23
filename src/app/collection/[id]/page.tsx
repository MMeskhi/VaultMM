import { notFound } from "next/navigation";
import { layoutPlan } from "@/catalog/packaging";
import { ArtworkGrid } from "@/components/player/reader";
import { spineDetails } from "@/components/player/spine";
import { SpinePreview } from "@/components/player/spine-preview";
import { Viewer } from "@/components/player/viewer";
import { getAlbum } from "@/db/catalog";

export default async function AlbumPage({
  params,
}: PageProps<"/collection/[id]">) {
  const album = await getAlbum((await params).id);
  if (!album) notFound();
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
      <div className="mx-auto grid max-w-page gap-10 px-margin py-10 md:grid-cols-[2fr_3fr] md:gap-16 md:py-14">
        <section aria-label="Release and artwork">
          <h2 className="section-head">Release details</h2>
          <SpinePreview
            details={spineDetails(album)}
            count={album.discs.length}
            artwork={album.artwork}
          />
          <ArtworkGrid
            jewelInsert={
              layoutPlan(album.packaging, album.discs.length, album.layout)
                .jewelInsert
            }
            title={album.title}
            artist={album.artist}
            artwork={album.artwork}
          />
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
                    <dd className="text-right">{value}</dd>
                  </div>
                ),
            )}
          </dl>
        </section>
        <section aria-label="Tracklist and review">
          <h2 className="section-head">Tracklist</h2>
          {Array.from(album.discs.entries(), ([i, disc]) => (
            <div key={`disc-${i + 1}`} className="mb-8">
              <h3 className="mb-2 bg-secondary px-3 py-2 font-technical text-base tracking-wide uppercase">
                {disc.name
                  ? `${i + 1}. ${disc.name}`
                  : `${disc.format} ${i + 1}`}
              </h3>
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
                    <span className="ml-auto shrink-0 font-mono text-sm text-muted">
                      {track.duration}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
          {album.review && (
            <>
              <h2 className="section-head">Review</h2>
              <p className="whitespace-pre-wrap font-display text-2xl leading-relaxed">
                {album.review}
              </p>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
