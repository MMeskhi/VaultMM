import type { PublicAlbum } from "../db/catalog";

export const views = ["Shelf", "Grid", "List"] as const;
export const sorts = [
  "Artist",
  "Year",
  "Rating",
  "Date added",
  "Custom",
] as const;
export type Preferences = {
  view: (typeof views)[number];
  sort: (typeof sorts)[number];
  order: string[];
};

export function preferences(value?: Partial<Preferences> | null): Preferences {
  return {
    view: "Shelf",
    sort: value?.sort && sorts.includes(value.sort) ? value.sort : "Artist",
    order: Array.isArray(value?.order)
      ? value.order.filter((id) => typeof id === "string")
      : [],
  };
}

const alphabet = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base",
});
const byArtist = (a: PublicAlbum, b: PublicAlbum) =>
  alphabet.compare(a.artist, b.artist) ||
  alphabet.compare(a.title, b.title) ||
  a.id.localeCompare(b.id);

export function browse(
  albums: PublicAlbum[],
  { sort, order }: Pick<Preferences, "sort" | "order">,
  query: string,
) {
  const words = query.toLowerCase().trim().split(/\s+/);
  const matches = query.trim()
    ? albums.filter((album) => {
        const entry = [
          album.artist,
          album.title,
          album.year,
          album.releaseYear,
          album.catalogNumber,
          album.label,
          album.packaging,
        ]
          .join(" ")
          .toLowerCase();
        return words.every((word) => entry.includes(word));
      })
    : albums.slice();
  if (sort === "Date added") return matches;
  if (sort === "Custom") {
    const positions = new Map(order.map((id, i) => [id, i]));
    // New publications follow existing ones. Missing copies leave no holes.
    const rank = (a: PublicAlbum) => positions.get(a.id) ?? order.length;
    return matches.sort((a, b) => rank(a) - rank(b) || byArtist(a, b));
  }
  if (sort === "Rating")
    return matches.sort(
      (a, b) => Number(b.rating) - Number(a.rating) || byArtist(a, b),
    );
  if (sort === "Year") {
    const year = (a: PublicAlbum) =>
      Number(a.year || a.releaseYear) || Infinity;
    return matches.sort((a, b) => year(a) - year(b) || byArtist(a, b));
  }
  return matches.sort(byArtist);
}

export function moveAlbum(albums: PublicAlbum[], from: number, to: number) {
  const ids = albums.map((album) => album.id);
  ids.splice(to, 0, ...ids.splice(from, 1));
  return ids;
}

// Use the same thickness budget at all widths. The first copy goes on
// the bottom, and a case that would exceed the headroom starts a new pile.
export function stackCases<T extends { thickness: number }>(
  cases: T[],
  capacity = 120,
) {
  const stacks: T[][] = [];
  let height = 0;
  for (const item of cases) {
    if (!stacks.length || height + item.thickness > capacity) {
      stacks.push([]);
      height = 0;
    }
    stacks[stacks.length - 1].push(item);
    height += item.thickness;
  }
  return stacks;
}

// Keep a stationary row while browsing visible cases. A jump from the
// scrubber or a return from the viewer can place the current spine offscreen.
export function shelfScrollLeft(
  left: number,
  width: number,
  scroll: number,
  viewport: number,
  total: number,
) {
  if (left >= scroll && left + width <= scroll + viewport) return scroll;
  return Math.max(0, Math.min(total - viewport, left + (width - viewport) / 2));
}
