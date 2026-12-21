import type { AlbumInput, Disc } from "./album";
import { canonicalBarcode } from "./barcode.mjs";

export type Release = {
  id?: string;
  artist: string;
  title: string;
  barcode: string | null;
  year: string;
  editionYear: string;
  date: string;
  note?: string;
  packaging: string;
  markets: string[];
  labels: string[];
  genres: string[];
  imprints: { label: string; catalogNumber: string }[];
  discs: {
    name: string;
    format: string;
    count?: number;
    tracks?: { title: string; seconds: number | null }[];
  }[];
};
export type Query =
  | string
  | {
      artist?: string;
      title?: string;
      catalog?: string;
      label?: string;
      year?: string;
    };

export function blankDisc(): Disc {
  return { name: "", format: "CD", tracks: [] };
}
export function initialAlbum(entry?: Partial<AlbumInput>): AlbumInput {
  const blank: AlbumInput = {
    artist: "",
    title: "",
    year: "",
    editionYear: "",
    genres: "",
    label: "",
    catalogNumber: "",
    barcode: "",
    country: "",
    edition: "",
    packaging: "Jewel case",
    layout: undefined,
    discs: [blankDisc()],
    acquired: "",
    condition: "",
    price: "",
    shop: "",
    notes: "",
    review: "",
    rating: "",
    published: false,
    releaseId: undefined,
  };
  // Whitelist persisted album fields. Entry also has server timestamps and artwork.
  if (entry)
    for (const key of Object.keys(blank) as (keyof AlbumInput)[]) {
      if (entry[key] !== undefined) Object.assign(blank, { [key]: entry[key] });
    }
  return blank;
}

type Identity = {
  artist?: string;
  title?: string;
  catalogNumber?: string | null;
  barcode?: string | null;
  releaseId?: string | null;
};
function normalize(value?: string | null) {
  return value?.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}
export function identityKeys(copy: Identity) {
  const artist = normalize(copy.artist);
  const title = normalize(copy.title);
  const catalog = normalize(copy.catalogNumber)?.replace(/[\s-]/g, "");
  const barcode = canonicalBarcode(copy.barcode ?? "");
  return {
    "Same release": copy.releaseId || undefined,
    "Same barcode": barcode || undefined,
    "Same catalog number":
      artist && catalog ? JSON.stringify([artist, catalog]) : undefined,
    "Same artist and title":
      artist && title ? JSON.stringify([artist, title]) : undefined,
  };
}

export function matchReason(album: Identity, copy: Identity) {
  const other = identityKeys(copy);
  for (const [reason, key] of Object.entries(identityKeys(album))) {
    if (key && key === other[reason as keyof typeof other]) return reason;
  }
}

export function duration(seconds: number | null) {
  if (
    seconds === null ||
    !Number.isInteger(seconds) ||
    seconds < 0 ||
    seconds >= 60000
  )
    return "";
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function trackCount(discs: Disc[]) {
  return discs.reduce(
    (total, d) => total + d.tracks.filter((t) => t.title.trim()).length,
    0,
  );
}

export function suggestion(album: AlbumInput, release: Release, imprint = 0) {
  const next = { ...album };
  const skipped: string[] = [];
  const pair = release.imprints[imprint];
  const fields = {
    artist: release.artist,
    title: release.title,
    year: release.year,
    editionYear: release.editionYear,
    label: pair?.label,
    catalogNumber: pair?.catalogNumber,
    barcode: release.barcode,
    country: release.markets.join(", "),
    genres: release.genres.join(", "),
  };
  for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
    const text = fields[key]?.trim();
    if (!text || next[key].trim()) continue;
    if (
      text.length > 300 ||
      ((key === "year" || key === "editionYear") && !/^\d{4}$/.test(text))
    ) {
      skipped.push(key);
      continue;
    }
    next[key] = text;
  }
  if (release.id) next.releaseId = release.id;
  const discs = release.discs;
  const hasRows = album.discs.some((d) =>
    d.tracks.some((t) => t.title.trim() || t.duration),
  );
  const compatible =
    album.discs.length === discs.length ||
    (album.discs.length === 1 &&
      !album.discs[0].name &&
      album.discs[0].format === "CD" &&
      !hasRows);
  if (discs.length && !compatible) skipped.push("different disc count");
  else if (
    discs.length &&
    (discs.length > 20 ||
      discs.some(
        (d) =>
          d.name.length > 300 ||
          !["CD", "CD-R"].includes(d.format) ||
          !d.tracks?.length ||
          d.tracks.length > 150 ||
          d.tracks.some(
            (t) =>
              !t.title?.trim() ||
              t.title.length > 300 ||
              (t.seconds !== null && !duration(t.seconds)),
          ),
      ))
  ) {
    skipped.push("unsupported or incomplete tracklist");
  } else if (discs.length) {
    next.discs = discs.map((d, i) => {
      const current = album.discs[i];
      if (current?.tracks.some((t) => t.title.trim() || t.duration))
        return current;
      return {
        name: current?.name || d.name,
        format:
          current?.format === "CD-R" || d.format === "CD-R" ? "CD-R" : "CD",
        tracks:
          d.tracks?.map((t) => ({
            title: t.title,
            duration: duration(t.seconds),
          })) ?? [],
      };
    });
  }
  return { album: next, skipped };
}
