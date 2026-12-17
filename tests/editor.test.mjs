import assert from "node:assert/strict";
import test from "node:test";
import { albumInput } from "../src/catalog/album.ts";
import { commonRelease } from "../src/catalog/compare-releases.mjs";
import {
  blankDisc,
  initialAlbum,
  matchReason,
  suggestion,
  trackCount,
} from "../src/catalog/editor.ts";

const release = {
  id: "24e93d85-dc05-4cbd-8da4-753885218550",
  title: "Imaginal Disk",
  artist: "Magdalena Bay",
  barcode: "810090095356",
  year: "2024",
  editionYear: "2025",
  markets: ["Canada", "Europe"],
  genres: ["pop"],
  labels: ["Mom+Pop · MP770"],
  packaging: "Gatefold Cover",
  date: "2025",
  imprints: [
    { label: "Mom+Pop", catalogNumber: "MP770" },
    { label: "Example", catalogNumber: "002" },
  ],
  discs: [
    {
      name: "Album",
      format: "CD",
      tracks: [
        { title: "First", seconds: 63 },
        { title: "Second", seconds: null },
      ],
    },
    {
      name: "Bonus",
      format: "CD-R",
      tracks: [{ title: "Live", seconds: 3600 }],
    },
  ],
};
test("review maps ordered discs, selected label pair and missing lengths to a private draft", () => {
  const before = initialAlbum();
  const { album, skipped } = suggestion(before, release, 1);
  assert.deepEqual(skipped, []);
  assert.equal(album.published, false);
  assert.equal(album.packaging, "Jewel case");
  assert.equal(album.label, "Example");
  assert.equal(album.catalogNumber, "002");
  assert.equal(album.country, "Canada, Europe");
  assert.equal(album.releaseId, release.id);
  assert.equal(trackCount(album.discs), 3);
  assert.deepEqual(
    album.discs[0].tracks.map((t) => t.duration),
    ["1:03", ""],
  );
  assert.equal(album.discs[1].format, "CD-R");
  assert.equal(album.discs[1].tracks[0].duration, "60:00");
  assert.deepEqual(albumInput.parse(album), album);
  assert.deepEqual(before, initialAlbum());
});

test("autofill protects edited fields and whole populated tracklists, including partial rows", () => {
  const original = initialAlbum({
    artist: "Owner",
    label: "My label",
    notes: "Secret",
    review: "Public",
    published: true,
    packaging: "Digisleeve",
    discs: [
      { ...blankDisc(), tracks: [{ title: "", duration: "0:12" }] },
      { ...blankDisc(), name: "My extra" },
    ],
  });
  const { album } = suggestion(original, release);
  for (const key of [
    "artist",
    "label",
    "notes",
    "review",
    "published",
    "packaging",
  ])
    assert.equal(album[key], original[key]);
  assert.deepEqual(album.discs[0], original.discs[0]);
  assert.equal(album.discs[1].name, "My extra");
  assert.equal(album.discs[1].tracks[0].title, "Live");
});
test("different disc layouts, incomplete and oversized tracks stay out of the draft", () => {
  const current = initialAlbum({
    discs: [{ ...blankDisc(), name: "Keep me" }],
  });
  const proposal = suggestion(current, release);
  assert.deepEqual(proposal.album.discs, current.discs);
  assert.ok(proposal.skipped.length);
  for (const tracks of [
    undefined,
    [],
    Array(151).fill({ title: "Song", seconds: 60 }),
    [{ title: "", seconds: 0 }],
  ]) {
    const result = suggestion(initialAlbum(), {
      ...release,
      discs: [{ ...release.discs[0], tracks }],
    });
    assert.deepEqual(result.album.discs, [blankDisc()]);
    assert.ok(result.skipped.length);
  }
});
test("shared data excludes disputed label pairs, dates and pressing IDs", () => {
  const other = {
    ...release,
    editionYear: "2026",
    id: "another",
    imprints: [release.imprints[1]],
  };
  const common = commonRelease([release, other]);
  const { album } = suggestion(initialAlbum(), common);
  assert.equal(album.editionYear, "");
  assert.equal(album.releaseId, undefined);
  assert.equal(album.catalogNumber, "002");
  assert.equal(trackCount(album.discs), 3);
});
test("duplicate warnings distinguish release, equivalent UPC, catalog and album matches", () => {
  const { album } = suggestion(initialAlbum(), release);
  assert.equal(matchReason(album, { releaseId: release.id }), "Same release");
  assert.equal(
    matchReason(album, { barcode: "0 810090 095356" }),
    "Same barcode",
  );
  assert.equal(
    matchReason(album, { artist: "MAGDALENA  BAY", catalogNumber: "mp-770" }),
    "Same catalog number",
  );
  assert.equal(
    matchReason(album, { artist: "Magdalena Bay", title: " imaginal disk " }),
    "Same artist and title",
  );
  assert.equal(
    matchReason(album, { artist: "Another", catalogNumber: "MP770" }),
    undefined,
  );
  assert.equal(matchReason({}, {}), undefined);
  assert.equal(matchReason({ barcode: "bad" }, { barcode: "bad" }), undefined);
});
test("initial values from older rows never include artwork or internal columns", () => {
  const album = initialAlbum({
    title: "Original",
    artist: "Artist",
    id: "internal",
    artwork: [{ role: "Front" }],
    artworkSources: {},
    updated: new Date(),
  });
  assert.equal(album.releaseId, undefined);
  for (const key of ["id", "artwork", "artworkSources", "updated"])
    assert.equal(key in album, false);
  assert.ok(albumInput.safeParse(album).success);
});
