import { z } from "zod";
import { albumInput } from "./album";

const id = z.uuid();
const date = z.iso.datetime();
const personalFields = {
  price: true,
  shop: true,
  notes: true,
  acquired: true,
  condition: true,
} as const;
const identity = { artist: true, title: true, published: true } as const;
const record = albumInput
  .pick(identity)
  .extend({
    id,
    updated: date,
    details: albumInput.omit({ ...identity, ...personalFields }).strict(),
    personal: albumInput
      .pick(personalFields)
      .extend({
        addedAt: date.optional(),
        dismissedArtwork: z.array(z.string().max(64)).max(500).optional(),
        artworkSources: z
          .record(
            id,
            z.strictObject({
              release: id,
              image: z.string().regex(/^\d{1,16}$/),
            }),
          )
          .optional(),
      })
      .strict(),
  })
  .strict();
const photo = z.strictObject({
  id,
  albumId: id,
  role: z.string().min(1).max(80),
  position: z.int().nonnegative(),
  created: date,
});
export const catalog = z
  .strictObject({
    format: z.literal("VaultMM/1"),
    exported: date,
    albums: z.array(record),
    photos: z.array(photo),
  })
  .refine((data) => {
    const ids = new Set(data.albums.map((a) => a.id));
    const pictures = new Map(data.photos.map((p) => [p.id, p.albumId]));
    return (
      ids.size === data.albums.length &&
      pictures.size === data.photos.length &&
      data.photos.every((p) => ids.has(p.albumId)) &&
      data.albums.every((a) =>
        Object.keys(a.personal.artworkSources ?? {}).every(
          (key) => pictures.get(key) === a.id,
        ),
      )
    );
  }, "Invalid copy or photo references");
export type Catalog = z.infer<typeof catalog>;

function cell(value: string) {
  // Keep spreadsheet applications from evaluating user-entered formulas.
  const safe = /^\s*[=+@-]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}
export function csv(data: Catalog) {
  const rows = data.albums.map(
    ({ id, artist, title, published, details: d, personal: p }) => [
      id,
      artist,
      title,
      published ? "Published" : "Draft",
      d.year,
      d.editionYear,
      d.edition,
      d.packaging,
      d.barcode,
      d.catalogNumber,
      d.country,
      d.label,
      d.genres,
      d.releaseId ?? "",
      String(d.discs.length),
      String(d.discs.reduce((n, disc) => n + disc.tracks.length, 0)),
      d.rating,
      d.review,
      p.acquired,
      p.shop,
      p.price,
      p.condition,
      p.notes,
    ],
  );
  return (
    "\uFEFF" +
    [
      [
        "ID",
        "Artist",
        "Album",
        "Status",
        "Year",
        "Edition year",
        "Edition",
        "Packaging",
        "Barcode",
        "Catalog number",
        "Country",
        "Label",
        "Genres",
        "MusicBrainz release",
        "Discs",
        "Tracks",
        "Rating",
        "Review",
        "Acquired",
        "Shop",
        "Price",
        "Condition",
        "Notes",
      ],
      ...rows,
    ]
      .map((row) => row.map(cell).join(","))
      .join("\r\n")
  );
}
