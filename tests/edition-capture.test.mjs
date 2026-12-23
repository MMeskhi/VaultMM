import assert from "node:assert/strict";
import test from "node:test";
import {
  captureQueue,
  framingHint,
  qualityHints,
} from "../src/app/admin/capture.ts";
import { artworkCoverage } from "../src/catalog/artwork-match.ts";
import {
  closestEdition,
  knownPackage,
  matchingImprint,
  sameAlbum,
} from "../src/catalog/edition.ts";
import { slots } from "../src/catalog/packaging.ts";

const cd = {
  title: "This Is Happening",
  artist: "LCD Soundsystem",
  barcode: "5099930990326",
  id: "one",
  packaging: "Jewel Case",
  imprints: [{ catalogNumber: "Virgin" }, { catalogNumber: "DFA 22503" }],
};
const sleeve = {
  ...cd,
  id: "two",
  packaging: "Cardboard/Paper Sleeve",
  imprints: [{ catalogNumber: "DFA 22501" }],
};
test("same barcode needs a tie breaker and a matching catalog number selects the right imprint", () => {
  const copies = [cd, sleeve];
  assert.equal(closestEdition(copies, cd.barcode, "", ""), undefined);
  assert.equal(
    closestEdition(copies, cd.barcode, "", "Cardboard sleeve").id,
    "two",
  );
  assert.equal(closestEdition(copies, cd.barcode, "DFA-22503", "").id, "one");
  assert.equal(matchingImprint(cd, "dfa22503"), 1);
  assert.equal(
    closestEdition(copies, cd.barcode, "DFA22501", "Jewel case"),
    undefined,
  );
  assert.equal(
    closestEdition(copies, "810090095356", "", "Jewel case"),
    undefined,
  );
});
test("ambiguous packaging and different albums never establish identity on their own", () => {
  assert.equal(knownPackage("Gatefold Cover"), undefined);
  assert.equal(
    closestEdition(
      [cd, { ...sleeve, title: "Different" }],
      "",
      "",
      "Jewel case",
    ),
    undefined,
  );
  assert.ok(sameAlbum(cd, { ...sleeve, artist: " lcd  soundsystem " }));
  assert.ok(!sameAlbum(cd, { ...cd, title: "Remixes" }));
  assert.ok(!sameAlbum(cd, { ...cd, artist: "Another artist" }));
});
test("coverage counts all physical views and excludes booklet pages from completeness", () => {
  const scans = [
    "Front,Sticker",
    "Front",
    "Back",
    "Medium",
    "Panel",
    "Panel",
    "Booklet",
    "Booklet",
  ].map((types, i) => ({
    id: String(i),
    types: types.split(","),
    comment: "",
  }));
  const single = artworkCoverage(scans, slots("Digisleeve", 1));
  assert.equal(single.complete, true);
  assert.equal(single.cover, "1");
  assert.equal(single.booklet, 2);
  const pair = artworkCoverage(scans, slots("Digisleeve", 2));
  assert.equal(pair.complete, false);
  assert.equal(pair.groups[2].count, 0);
  assert.equal(artworkCoverage(scans, slots("Jewel case", 1)).complete, false);
  assert.equal(
    artworkCoverage(scans.slice(6), slots("Digisleeve", 1)).complete,
    false,
  );
});
test("capture skips filled views, respects the staging limit and excludes unbounded booklet pages", () => {
  const views = [...slots("Digisleeve", 2), "Booklet"];
  assert.deepEqual(
    captureQueue(views, (r) => r === "Front" || r === "Disc 1", 2),
    ["Back", "Inside left", "Inside right", "Disc 2"],
  );
  assert.deepEqual(
    captureQueue(views, () => false, 39),
    ["Front"],
  );
  assert.deepEqual(
    captureQueue(views, () => true, 0),
    [],
  );
});
test("quality checks distinguish soft, clipped and detailed samples", () => {
  function pixels(at) {
    const data = new Uint8ClampedArray(100 * 100 * 4);
    for (let i = 0; i < 10000; i++)
      data.fill(at(i % 100, Math.floor(i / 100)), i * 4, i * 4 + 3);
    return { data, width: 100, height: 100 };
  }
  assert.match(qualityHints(pixels(() => 130)).join(" "), /blur/);
  assert.match(
    qualityHints(
      pixels((x, y) => (Math.hypot(x - 50, y - 50) < 13 ? 255 : 60)),
    ).join(" "),
    /glare/,
  );
  assert.deepEqual(qualityHints(pixels((x, y) => (x * y) % 210)), []);
  const quad = [
    { x: 0.1, y: 0.1 },
    { x: 0.9, y: 0.1 },
    { x: 0.9, y: 0.9 },
    { x: 0.1, y: 0.9 },
  ];
  assert.equal(framingHint(quad), "");
  assert.match(framingHint(), /outline/);
  assert.match(
    framingHint(quad.map(({ x, y }) => ({ x: x * 0.4, y: y * 0.4 }))),
    /closer/,
  );
  assert.match(framingHint([{ x: 0, y: 0 }, ...quad.slice(1)]), /corners/);
});
