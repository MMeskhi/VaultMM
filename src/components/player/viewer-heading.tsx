import Link from "next/link";
import type { AlbumInput } from "@/catalog/album";
import { Button } from "@/components/ui/button";
import styles from "./viewer.module.css";

export function ViewerHeading({
  copy,
  count,
  closePreview,
  rating,
}: {
  copy: Pick<AlbumInput, "title" | "artist" | "packaging"> & {
    catalogNumber?: string;
    layout?: AlbumInput["layout"] | null;
  };
  count: number;
  closePreview?: () => void;
  rating?: string;
}) {
  const { title, artist, packaging } = copy;
  return (
    <>
      <header className={styles.index}>
        {closePreview ? (
          <Button variant="text" onClick={closePreview}>
            ← Back to editor
          </Button>
        ) : (
          <Link
            href="/collection"
            className="inline-flex min-h-11 items-center gap-2 font-medium hover:text-focus"
          >
            <span aria-hidden="true">←</span> Collection
          </Link>
        )}
        <p className="label text-right">
          <span className="hidden sm:inline">
            {copy.catalogNumber && <>{copy.catalogNumber} / </>}
          </span>
          {packaging}
          {packaging === "Digipak" && copy.layout?.panels
            ? ` · ${copy.layout.panels} panels`
            : ""}{" "}
          · {count} {count === 1 ? "disc" : "discs"}
        </p>
      </header>
      <div className={styles.credit}>
        <p>
          {artist}
          {rating && (
            <span
              className={styles.rating}
              role="img"
              aria-label={`Rating ${rating} out of 5`}
            >
              ★ {rating} / 5
            </span>
          )}
        </p>
        <h1 className="font-display text-[clamp(2.35rem,5.1vw,5rem)] leading-[.98] tracking-[-.055em]">
          {title}
        </h1>
      </div>
    </>
  );
}
