import {
  type AlbumInput,
  type Disc,
  type Layout,
  packages,
} from "@/catalog/album";
import { blankDisc } from "@/catalog/editor";
import { slots } from "@/catalog/packaging";
import { Button } from "@/components/ui/button";
import { Configurator } from "./configurator";
import styles from "./editor.module.css";
import { Tracklist } from "./tracklist";

export const sections = [
  "Packaging",
  "Release details",
  "Tracklist",
  "Review & notes",
] as const;
export type Section = (typeof sections)[number];
type Props = {
  album: AlbumInput;
  change: (patch: Partial<AlbumInput>) => void;
  section: Section;
  find: () => void;
  invalid?: string;
  photos: string[];
};
const fields = {
  artist: "Artist",
  title: "Album title",
  year: "Original year",
  editionYear: "Edition year",
  genres: "Genres",
  country: "Country",
  label: "Record label",
  catalogNumber: "Catalog number",
  barcode: "Barcode",
  edition: "Edition notes",
  acquired: "Acquired",
  price: "Purchase price",
  shop: "Purchased from",
  condition: "Condition",
};
const more = [
  "genres",
  "country",
  "label",
  "catalogNumber",
  "barcode",
  "edition",
] as const;
const personal = ["acquired", "price", "shop", "condition"] as const;
const grid = "grid gap-4 sm:grid-cols-2 text-sm";
const discNumbers = Array.from({ length: 20 }, (_, i) => i + 1);
const fold = "mt-6 border-t border-rule py-4";
const summary = "cursor-pointer text-base font-medium";

export function Sections({
  album,
  change,
  section,
  find,
  invalid,
  photos,
}: Props) {
  function field(name: keyof typeof fields) {
    const numeric =
      name === "year" || name === "editionYear" || name === "barcode";
    const required = name === "artist" || name === "title";
    return (
      <label key={name} className="min-w-0">
        {fields[name]} {required && <span className="text-focus">*</span>}
        <input
          className={styles.input}
          placeholder={
            name === "price" ? "e.g. 12.50 (USD) or 35 GEL" : undefined
          }
          name={name}
          value={album[name]}
          required={required}
          type={name === "acquired" ? "date" : "text"}
          inputMode={numeric ? "numeric" : undefined}
          maxLength={numeric && name !== "barcode" ? 4 : 300}
          aria-invalid={invalid === name}
          onChange={(e) => change({ [name]: e.target.value })}
        />
      </label>
    );
  }
  function update(index: number, patch: Partial<Disc>) {
    change({
      discs: album.discs.map((d, i) => (i === index ? { ...d, ...patch } : d)),
    });
  }
  function layout(
    packaging: AlbumInput["packaging"],
    count: number,
    custom?: Layout,
  ) {
    if (
      packaging === album.packaging &&
      count !== album.discs.length &&
      album.layout
    )
      custom = {
        ...album.layout,
        places: undefined,
        inner: undefined,
        booklet: undefined,
      };
    const before = slots(album.packaging, album.discs.length, album.layout);
    const after = slots(packaging, count, custom);
    const orphan = photos.filter(
      (role) => before.includes(role) && !after.includes(role),
    );
    const loss = album.discs
      .slice(count)
      .some((d) => d.name || d.tracks.length || d.format !== "CD");
    if (
      (loss || orphan.length) &&
      !window.confirm(
        [
          loss ? "This removes disc information and tracks." : "",
          orphan.length
            ? "These photos won’t fit the new layout. Check them in Artwork. " +
              orphan.join(", ")
            : "",
          "Change packaging?",
        ]
          .filter(Boolean)
          .join("\n"),
      )
    )
      return;
    change({
      packaging,
      layout: custom,
      discs: Array.from(
        { length: count },
        (_, i) => album.discs[i] ?? blankDisc(),
      ),
    });
  }
  if (section === "Packaging")
    return (
      <>
        <div className={grid}>
          <label>
            Case or sleeve
            <select
              className={styles.input}
              value={album.packaging}
              onChange={(e) =>
                layout(
                  e.target.value as AlbumInput["packaging"],
                  album.discs.length,
                )
              }
            >
              {packages.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Number of discs
            <select
              className={styles.input}
              value={album.discs.length}
              onChange={(e) => layout(album.packaging, Number(e.target.value))}
            >
              {discNumbers.map((number) => (
                <option key={number}>{number}</option>
              ))}
            </select>
          </label>
        </div>
        <Configurator
          album={album}
          set={(custom) => layout(album.packaging, album.discs.length, custom)}
        />
        <p className="mt-5 text-sm text-muted">
          Check the physical copy before cropping. This layout has spaces for{" "}
          {slots(album.packaging, album.discs.length, album.layout)
            .join(", ")
            .toLowerCase()}{" "}
          and booklet pages.
        </p>
      </>
    );
  if (section === "Release details")
    return (
      <>
        <div className={grid}>
          {field("artist")}
          {field("title")}
          {field("year")}
          {field("editionYear")}
        </div>
        <details
          className={fold}
          open={more.some((key) => key === invalid) || undefined}
        >
          <summary className={summary}>Label, barcode & edition</summary>
          <div className={`${grid} mt-4`}>{more.map(field)}</div>
        </details>
        <Button variant="text" className="text-focus" onClick={find}>
          Find missing details →
        </Button>
        {album.releaseId && (
          <p className="mt-3 text-sm">
            Linked to{" "}
            <a
              className="underline"
              target="_blank"
              rel="noreferrer"
              href={`https://musicbrainz.org/release/${album.releaseId}`}
            >
              MusicBrainz ↗
            </a>
            <button
              type="button"
              className="ml-4 underline"
              onClick={() => change({ releaseId: undefined })}
            >
              Unlink
            </button>
          </p>
        )}
      </>
    );
  if (section === "Tracklist")
    return (
      <>
        <p className="text-sm text-muted">
          Star your favorite tracks to highlight them on the album page. Paste a
          tracklist into an empty title, one track per line. Add a duration like
          4:22 at the end.
        </p>
        {album.discs.map((disc, i) => (
          <fieldset className="mt-6 min-w-0" key={discNumbers[i]}>
            <legend className="label mb-3">Disc {i + 1}</legend>
            <div className="flex gap-3">
              <select
                aria-label={`Disc ${i + 1} format`}
                className="border border-rule p-2"
                value={disc.format}
                onChange={(e) =>
                  update(i, { format: e.target.value as Disc["format"] })
                }
              >
                <option>CD</option>
                <option>CD-R</option>
              </select>
              <input
                aria-label={`Disc ${i + 1} title`}
                className="min-w-0 grow border border-rule p-2"
                maxLength={300}
                value={disc.name}
                placeholder="Disc title (optional)"
                onChange={(e) => update(i, { name: e.target.value })}
              />
            </div>
            <Tracklist
              disc={i + 1}
              tracks={disc.tracks}
              onChange={(tracks) => update(i, { tracks })}
            />
          </fieldset>
        ))}
      </>
    );
  return (
    <>
      <label className="block text-sm">
        Rating
        <select
          value={album.rating}
          onChange={(e) => change({ rating: e.target.value })}
          className={styles.input}
        >
          <option value="">Unrated</option>
          {[1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((n) => (
            <option key={n} value={n}>
              ★ {n} / 5
            </option>
          ))}
        </select>
      </label>
      <label className="mt-5 block text-sm">
        Public review
        <textarea
          className={styles.input}
          maxLength={10000}
          rows={5}
          value={album.review}
          onChange={(e) => change({ review: e.target.value })}
        />
      </label>
      <details
        className={fold}
        open={personal.some((key) => key === invalid) || undefined}
      >
        <summary className={summary}>Private details & notes</summary>
        <p className="mt-2 mb-5 text-sm text-muted">
          Prices on published albums count toward public totals by currency.
          Prices without a currency count as USD. Acquisition dates determine
          collection growth and recent albums. Exact dates, shops and notes stay
          private.
        </p>
        <div className={grid}>{personal.map(field)}</div>
        <label className="mt-5 block text-sm">
          Private notes
          <textarea
            className={styles.input}
            maxLength={10000}
            rows={4}
            value={album.notes}
            onChange={(e) => change({ notes: e.target.value })}
          />
        </label>
      </details>
    </>
  );
}
