import assert from "node:assert/strict";
import test from "node:test";
import { packages, slots } from "../src/catalog/album.ts";
import {
  contrast,
  drawSpine,
  palette,
  spineDetails,
  spineSize,
} from "../src/components/player/spine.ts";

const release = {
  artist: "Magdalena Bay",
  title: "Imaginal Disk",
  label: "Mom+Pop",
  catalogNumber: "00127",
  year: "1998",
  editionYear: "2024",
  packaging: "Jewel case",
  discs: [{ format: "CD" }, { format: "CD" }],
};
test("spine print is not a photo slot for any package or disc count", () => {
  for (const name of packages)
    for (const n of [1, 2, 3, 20]) {
      assert.equal(slots(name, n).includes("Spine"), false);
      const [width, height] = spineSize(name, n);
      assert.ok(width > height && height > 0);
    }
});
test("artwork colors favor the binding edge and ignore transparent pixels", () => {
  const blue = [24, 62, 192, 255],
    yellow = [255, 216, 108, 255];
  const colors = palette(
    [blue, blue, yellow, yellow, yellow, [0, 0, 0, 0]].flat(),
    6,
  );
  assert.deepEqual(colors.base, blue.slice(0, 3));
  assert.deepEqual(colors.accent, yellow.slice(0, 3));
  assert.deepEqual(palette([80, 0, 0, 0], 1), palette([], 1));
});
test("monochrome covers always produce readable ink and format stamps", () => {
  for (let v = 0; v < 256; v++) {
    const colors = palette([v, v, v, 255], 1);
    assert.ok(contrast(colors.base, colors.ink) >= 4.5);
    assert.ok(contrast(colors.accent, colors.stamp) >= 4.5);
  }
});
test("edition metadata keeps catalog zeros, prefers edition year and excludes personal fields", () => {
  const details = spineDetails({ ...release, notes: "private", price: "55" });
  assert.equal(details.releaseYear, "2024");
  assert.equal(details.catalogNumber, "00127");
  assert.ok(!("notes" in details) && !("price" in details));
  assert.equal(
    spineDetails({ ...release, editionYear: "" }).releaseYear,
    "1998",
  );
  assert.equal(
    spineDetails({ ...release, discs: [{ format: "CD-R" }] }).format,
    "CD-R",
  );
});
test("long credits leave room for the catalog and disc count on all packages", () => {
  for (const packaging of packages) {
    const labels = [];
    const ctx = {
      fillRect() {},
      beginPath() {},
      arc() {},
      stroke() {},
      measureText(text) {
        return { width: text.length * 17 };
      },
      fillText(text, x, y, maxWidth) {
        labels.push(text);
        assert.ok(maxWidth > 0 && x >= 0 && y >= 0);
      },
    };
    const canvas = { getContext: () => ctx };
    drawSpine(
      canvas,
      spineDetails({
        ...release,
        packaging,
        label: "L".repeat(300),
        artist: "X".repeat(300),
        title: "Y".repeat(300),
      }),
      2,
      palette([], 1),
    );
    assert.ok(labels.includes("2×CD"));
    assert.ok(labels.some((s) => s.includes("00127")));
    assert.ok(labels.some((s) => s.includes("2024")));
    assert.equal(labels.filter((s) => s.endsWith("…")).length, 3);
  }
});
