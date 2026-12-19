import type { AlbumInput } from "./album";
import { canonicalBarcode } from "./barcode.mjs";
import type { Release } from "./editor";

type Package = AlbumInput["packaging"];
const packaging: Record<string, Package> = {
  "jewel case": "Jewel case",
  "slim jewel case": "Jewel case",
  "double jewel case": "Double jewel case",
  digipak: "Digipak",
  digisleeve: "Digisleeve",
  "cardboard/paper sleeve": "Cardboard sleeve",
  "cardboard sleeve": "Cardboard sleeve",
  box: "Box set",
  "box set": "Box set",
};
export function knownPackage(value: string): Package | undefined {
  const key = value.trim().toLowerCase();
  return Object.hasOwn(packaging, key) ? packaging[key] : undefined;
}
const normalize = (s: string) =>
  s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
const catalog = (s: string) => normalize(s).replace(/[\s.-]/g, "");
export function matchingImprint(r: Release, number: string) {
  const cat = catalog(number);
  return cat
    ? r.imprints.findIndex((i) => catalog(i.catalogNumber) === cat)
    : -1;
}
export function sameAlbum(a: Pick<Release, "title" | "artist">, b: Release) {
  return Boolean(
    a.title.trim() &&
      a.artist.trim() &&
      normalize(a.title) === normalize(b.title) &&
      normalize(a.artist) === normalize(b.artist),
  );
}

export function closestEdition(
  releases: Release[],
  barcode: string,
  number: string,
  pack: Package | "",
) {
  const code = canonicalBarcode(barcode);
  const cat = catalog(number);
  const oneAlbum = releases.every((r) => sameAlbum(releases[0], r));
  const candidates = releases
    .flatMap((r) => {
      const reasons: string[] = [];
      if (!r.id) return [];
      if (code && r.barcode) {
        if (canonicalBarcode(r.barcode) !== code) return [];
        reasons.push("barcode");
      }
      const imprints = r.imprints.filter((i) => i.catalogNumber);
      if (cat && imprints.length) {
        if (matchingImprint(r, number) < 0) return [];
        reasons.push("catalog number");
      }
      const known = knownPackage(r.packaging);
      if (
        pack &&
        r.packaging.toLowerCase() === "gatefold cover" &&
        pack !== "Digipak" &&
        pack !== "Digisleeve" &&
        pack !== "Other"
      )
        return [];
      if (pack && known) {
        if (known !== pack) return [];
        reasons.push("packaging");
      }
      // A package alone cannot identify a CD in broad artist searches.
      if (
        !reasons.length ||
        (reasons.every((reason) => reason === "packaging") && !oneAlbum)
      )
        return [];
      return [{ id: r.id, reasons }];
    })
    .sort((a, b) => b.reasons.length - a.reasons.length);
  if (candidates[0]?.reasons.length !== candidates[1]?.reasons.length)
    return candidates[0];
}
