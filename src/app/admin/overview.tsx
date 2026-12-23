import Image from "next/image";
import type { AlbumInput } from "@/catalog/album";
import { trackCount } from "@/catalog/editor";
import { slots } from "@/catalog/packaging";
import { spineDetails } from "@/components/player/spine";
import { SpinePreview } from "@/components/player/spine-preview";
import { Button } from "@/components/ui/button";
import { AutoArtwork, type useAutoArtwork } from "./auto-artwork";
import styles from "./editor.module.css";
import type { usePhotos } from "./photos";
import { type Section, sections } from "./sections";

type Props = {
  album: AlbumInput;
  photos: ReturnType<typeof usePhotos>;
  go: (name: Section | "Artwork" | "Visibility" | "Identify") => void;
  auto: ReturnType<typeof useAutoArtwork>;
  addNext: () => void;
};

const icons = [
  "M3 6.5 12 2l9 4.5v11L12 22l-9-4.5Z M3 6.5l9 5 9-5 M12 11.5V22 M7 4.5l9 5",
  "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  "M3 6h2m4 0h12M3 12h2m4 0h12M3 18h2m4 0h12",
  "M3 21l1-5L18 2l4 4-14 14Z M15 5l4 4",
];
export function Cover({
  album,
  photos,
  go,
}: Pick<Props, "album" | "photos" | "go">) {
  const front = photos.views("Front")[0]?.url;
  return (
    <aside className="flex min-w-0 items-center gap-5 md:sticky md:top-8 md:block">
      <button
        type="button"
        className={styles.stage}
        aria-label="Edit front cover"
        onClick={() => {
          photos.select("Front");
          go("Artwork");
        }}
      >
        <span className={styles.disc} />
        <span className={styles.sleeve}>
          {front ? (
            <Image
              unoptimized
              src={front}
              width={400}
              height={400}
              alt=""
              className="size-full object-cover"
            />
          ) : (
            <span className={styles.print}>
              <span>VAULT / MM</span>
              <span>CD — 01</span>
            </span>
          )}
        </span>
      </button>
      <div className="min-w-0 md:mt-6">
        <p className="label mb-3 text-muted md:border-t md:border-keyline md:pt-4">
          {[
            album.year,
            album.discs.length > 1
              ? `${album.discs.length} × CD`
              : album.discs[0].format,
          ]
            .filter(Boolean)
            .join(" / ")}
        </p>
        <h1 className="font-display text-[clamp(1.9rem,5vw,3.1rem)] leading-none tracking-[-0.045em] wrap-anywhere">
          {album.title || "Untitled album"}
        </h1>
        <p className="mt-2 wrap-anywhere">{album.artist || "Artist"}</p>
        <p className="mt-1 text-xs text-muted wrap-anywhere">
          {[album.label, album.catalogNumber].filter(Boolean).join(" · ")}
        </p>
      </div>
    </aside>
  );
}

export function Overview({ album, photos, go, addNext, auto }: Props) {
  const roles = [
    ...slots(album.packaging, album.discs.length, album.layout),
    "Booklet",
  ];
  const filled = roles.filter((r) => photos.surface(r));
  const count = trackCount(album.discs);
  const tracks = album.discs.flatMap((d) => d.tracks);
  const seconds = tracks.reduce((n, t) => {
    const [m, s] = t.duration.split(":").map(Number);
    return n + m * 60 + s;
  }, 0);
  const time =
    seconds > 0 && Number.isFinite(seconds)
      ? " · " +
        Math.floor(seconds / 60) +
        ":" +
        String(seconds % 60).padStart(2, "0")
      : "";
  const summaries = [
    album.packaging +
      (album.layout?.panels && album.packaging === "Digipak"
        ? ` · ${album.layout.panels} panels`
        : "") +
      (album.layout?.slipcase ? " · slipcase" : "") +
      " · " +
      album.discs.length +
      (album.discs.length === 1 ? " disc" : " discs"),
    !album.artist.trim() || !album.title.trim()
      ? "Add artist and title"
      : [album.label, album.catalogNumber, album.editionYear]
          .filter(Boolean)
          .join(" · ") || "Artist, title and edition",
    count
      ? count + (count === 1 ? " track" : " tracks") + time
      : "Add or paste tracks",
    album.rating
      ? `${album.rating} / 5`
      : album.review || album.notes
        ? "Edit your notes"
        : "Optional · Includes private details",
  ];
  function art(role: string) {
    photos.select(role);
    go("Artwork");
  }
  const primary = ["Front", "Back", "Disc 1"];
  const shown = [
    ...primary,
    ...roles.filter((r) => !primary.includes(r) && photos.surface(r)),
  ];
  const remaining = roles.filter((r) => !shown.includes(r));
  const missing = photos.missing(roles);
  if (photos.reviewing) shown.push(...remaining);
  else if (remaining.length)
    shown.push(remaining.length === 1 ? remaining[0] : "More");
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-4xl tracking-tight">
          {photos.reviewing ? "Review photos" : "Artwork"}
        </h2>
        <Button
          variant="text"
          className="text-focus"
          onClick={() => art(roles.find((r) => !filled.includes(r)) ?? "Front")}
        >
          Choose images →
        </Button>
      </div>
      <p className="mb-3 text-xs text-muted" role="status">
        {filled.length} of {roles.length} views ·{" "}
        {filled.length ? "Tap an image to edit" : "All optional"}
      </p>
      <div
        className={
          shown.length > 4
            ? "mb-4 grid grid-cols-3 items-start gap-2"
            : "mb-4 grid grid-cols-4 items-start gap-2"
        }
      >
        {shown.map((role) => {
          const picture = photos.surface(role);
          return (
            <button
              key={role}
              type="button"
              className="text-xs hover:text-focus"
              onClick={() => art(role === "More" ? remaining[0] : role)}
            >
              {picture ? (
                <Image
                  unoptimized
                  width={180}
                  height={180}
                  className={
                    "mb-1.5 aspect-square w-full object-contain " +
                    (role.startsWith("Disc ") ? "rounded-full" : "")
                  }
                  src={picture.url}
                  alt=""
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={
                    "mb-1.5 grid aspect-square place-items-center border border-dashed border-rule bg-ink/3 text-2xl font-light " +
                    (role.startsWith("Disc ") ? "rounded-full" : "")
                  }
                >
                  +
                </span>
              )}
              {role}
              {role === "Booklet" && picture
                ? ` (${photos.views(role).length})`
                : ""}
              {picture && "review" in picture && picture.review && (
                <span className="block text-focus">{picture.review}</span>
              )}
            </button>
          );
        })}
      </div>
      {missing.length > 0 && !auto.loading && (
        <Button
          className="mb-3 w-full border border-rule px-3"
          variant="text"
          onClick={() => {
            photos.guide(roles);
            go("Artwork");
          }}
        >
          Guided capture · {missing.length} missing{" "}
          {missing.length === 1 ? "view" : "views"} →
        </Button>
      )}
      {photos.reviewing && (
        <Button
          variant="text"
          className="mb-2 text-focus"
          onClick={() => photos.setReviewing(false)}
        >
          Finish review
        </Button>
      )}
      <AutoArtwork album={album} photos={photos} auto={auto} />
      <SpinePreview
        editor
        details={spineDetails(album)}
        count={album.discs.length}
        artwork={["Front", "Back"].flatMap((role) => {
          const photo = photos.views(role)[0];
          return photo
            ? [
                {
                  role,
                  id: "id" in photo ? photo.id : photo.url,
                  preview: photo.url,
                },
              ]
            : [];
        })}
      />
      <div className="border-t border-primary border-b border-rule">
        {sections.map((name, i) => (
          <button
            className={styles.row}
            key={name}
            type="button"
            onClick={() => go(name)}
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              strokeWidth="1.5"
              stroke="currentColor"
              fill="none"
            >
              <path d={icons[i]} />
            </svg>
            <span className="min-w-0">
              <span className="font-medium">{name}</span>
              <span className="mt-0.5 block text-xs text-muted wrap-anywhere">
                {summaries[i]}
              </span>
            </span>
            <span aria-hidden="true">›</span>
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
        <Button variant="text" onClick={() => go("Visibility")}>
          {album.published ? "Make private…" : "Publish…"}
        </Button>
        {!album.published && (
          <Button variant="text" className="text-focus" onClick={addNext}>
            Save draft & scan next →
          </Button>
        )}
      </div>
    </>
  );
}
