export function commonRelease(releases) {
  if (releases.length < 2) return null;
  const [first] = releases;
  const common = {};
  common.imprints = (first.imprints ?? []).filter((pair) =>
    releases.every((r) =>
      r.imprints?.some(
        (p) => p.label === pair.label && p.catalogNumber === pair.catalogNumber,
      ),
    ),
  );
  for (const field of [
    "artist",
    "title",
    "year",
    "editionYear",
    "date",
    "packaging",
    "barcode",
  ]) {
    common[field] = releases.every((r) => r[field] === first[field])
      ? first[field]
      : "";
  }
  for (const field of ["markets", "labels", "genres"]) {
    common[field] = first[field].filter((value) =>
      releases.every((r) => r[field].includes(value)),
    );
  }
  const sameTracks = releases.every(
    (r) =>
      r.discs.length === first.discs.length &&
      r.discs.every(
        (disc, i) =>
          disc.tracks?.length &&
          disc.tracks.length === first.discs[i].tracks?.length &&
          disc.tracks.every(
            (t, j) => t.title && t.title === first.discs[i].tracks[j].title,
          ),
      ),
  );
  common.discs = sameTracks
    ? first.discs.map((disc, i) => ({
        name: releases.every((r) => r.discs[i].name === disc.name)
          ? disc.name
          : "",
        format: releases.every((r) => r.discs[i].format === disc.format)
          ? disc.format
          : "",
        tracks: disc.tracks.map(({ title, seconds }, j) => ({
          title,
          seconds: releases.every(
            (r) => r.discs[i].tracks[j].seconds === seconds,
          )
            ? seconds
            : null,
        })),
      }))
    : [];
  return common;
}
