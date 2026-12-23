type Copy = {
  artist: string;
  genres: string;
  year: string;
  releaseYear: string;
};

export const groupKeys = ["artist", "genre", "decade"] as const;
export type Group = (typeof groupKeys)[number];

// Both the statistics and the linked shelf must count a tag only once per copy.
export function groups(copy: Copy, group: Group) {
  if (group === "artist") return [copy.artist.trim()];
  if (group === "decade") {
    const year = copy.year || copy.releaseYear;
    return year ? [`${year.slice(0, 3)}0s`] : [];
  }
  const unique = new Map<string, string>();
  for (const tag of copy.genres.split(/[,;\n]/)) {
    const name = tag.trim();
    if (name && !unique.has(name.toLowerCase()))
      unique.set(name.toLowerCase(), name);
  }
  return [...unique.values()];
}
