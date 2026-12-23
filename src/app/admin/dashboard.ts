import type { DashboardCopy } from "@/db/catalog";
import { identityKeys } from "../../catalog/editor";

export function duplicates(items: DashboardCopy[]) {
  const seen = new Map<string, string>();
  const matches = new Map<string, string>();
  for (const item of items) {
    for (const [reason, value] of Object.entries(identityKeys(item))) {
      if (!value) continue;
      const key = reason + value;
      const previous = seen.get(key);
      if (previous) {
        if (!matches.has(previous)) matches.set(previous, reason);
        if (!matches.has(item.id)) matches.set(item.id, reason);
      } else seen.set(key, item.id);
    }
  }
  return matches;
}

export const filters = {
  all: "All filters",
  missing: "Missing photos",
  cover: "No cover",
  tracks: "Missing tracks",
  details: "Missing details",
  duplicates: "Possible duplicates",
};

export const sorts = {
  artist: "Artist A–Z",
  title: "Title A–Z",
  edited: "Recently edited",
  added: "Recently added",
  year: "Release year ↓",
};

export const statuses = ["All", "Drafts", "Published"] as const;
export type Options = {
  query: string;
  status: (typeof statuses)[number];
  filter: keyof typeof filters;
  sort: keyof typeof sorts;
};
export const defaults: Options = {
  query: "",
  status: "All",
  filter: "all",
  sort: "artist",
};

function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[\s-]+/g, "");
}
// Server snapshots are immutable. Normalize each row only when first searched.
const index = new WeakMap<DashboardCopy, string>();
function searchText(a: DashboardCopy) {
  const cached = index.get(a);
  if (cached !== undefined) return cached;
  const text = normalize(
    [
      a.artist,
      a.title,
      a.country,
      a.catalogNumber,
      a.barcode,
      a.label,
      a.genres,
      a.year,
      a.editionYear,
      a.packaging,
    ].join("|"),
  );
  index.set(a, text);
  return text;
}

const titles = new Intl.Collator("en", { numeric: true });

export function results(
  items: DashboardCopy[],
  matches: Map<string, string>,
  { query, status, filter, sort }: Options,
) {
  const terms = query.trim().split(/\s+/).filter(Boolean).map(normalize);
  const rows = items.filter((a) => {
    if (status !== "All" && a.published !== (status === "Published"))
      return false;
    if (filter === "missing" && !a.missing.length) return false;
    if (filter === "tracks" && !a.missingTracks) return false;
    if (filter === "cover" && a.cover) return false;
    if (filter === "details" && a.year && a.label && a.genres) return false;
    if (filter === "duplicates" && !matches.has(a.id)) return false;
    if (!terms.length) return true;
    const text = searchText(a);
    return terms.every((t) => text.includes(t));
  });
  switch (sort) {
    case "title":
      return rows.sort((a, b) => titles.compare(a.title, b.title));
    case "year":
      return rows.sort((a, b) => Number(b.year) - Number(a.year));
    case "edited":
      return rows.sort((a, b) => b.updated.getTime() - a.updated.getTime());
    case "added":
      return rows.sort((a, b) =>
        (b.addedAt ?? "").localeCompare(a.addedAt ?? ""),
      );
    default:
      return rows;
  }
}
