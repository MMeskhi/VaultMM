import assert from "node:assert/strict";
import test from "node:test";
import { packages } from "../src/catalog/album.ts";
import { slots } from "../src/catalog/packaging.ts";
import {
  cachedSpine,
  contrast,
  drawSpine,
  palette,
  spineArtwork,
  spineDetails,
  spineSize,
} from "../src/components/player/spine.ts";

test("spine colors reuse public thumbnails without retaining previews or failed scans", async (t) => {
  const decodes = [];
  globalThis.Image = class {
    async decode() {
      decodes.push(this.src);
      if (this.src.includes("missing")) throw Error("No scan");
    }
  };
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        drawImage() {},
        getImageData: () => ({ data: [30, 60, 90, 255] }),
      }),
    }),
  };
  t.after(() => {
    delete globalThis.Image;
    delete globalThis.document;
  });
  const { signal } = new AbortController();
  const front = "/artwork/missing?thumb";
  const back = "/artwork/back?thumb";
  const print = await spineArtwork(front, back, signal);
  assert.deepEqual(print.colors.base, [30, 60, 90]);
  assert.equal(print.artwork, back);
  assert.equal(cachedSpine(front), undefined);
  assert.equal(await spineArtwork(back, undefined, signal), print);
  assert.equal(
    await spineArtwork(back, undefined, AbortSignal.abort()),
    undefined,
  );
  assert.deepEqual(decodes, [front, back]);
  for (const url of ["blob:preview", "/artwork/private?texture&preview"]) {
    assert.equal((await spineArtwork(url, undefined, signal)).artwork, url);
    assert.equal(cachedSpine(url), undefined);
  }
});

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
test("monochrome covers always produce readable ink", () => {
  for (let v = 0; v < 256; v++) {
    const colors = palette([v, v, v, 255], 1);
    assert.ok(contrast(colors.base, colors.ink) >= 4.5);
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
});
function printed(details, shelf = false) {
  const runs = [];
  const ctx = {
    scale() {},
    fillRect() {},
    measureText(text) {
      return {
        width:
          text.length *
          (parseInt(this.font.match(/(\d+)px/)[1], 10) * 0.53 +
            parseFloat(this.letterSpacing)),
        actualBoundingBoxAscent:
          parseInt(this.font.match(/(\d+)px/)[1], 10) * 0.7,
      };
    },
    fillText(text, x, y, maxWidth) {
      assert.ok(maxWidth > 0 && x >= 0 && x + maxWidth <= 2048);
      runs.push({ text, x, y, maxWidth, font: this.font, ink: this.fillStyle });
    },
  };
  const canvas = { getContext: () => ctx };
  const { fit } = drawSpine(canvas, details, 2, palette([], 1), shelf);
  return { runs, fit };
}

test("artist and title share one line without truncation across every package and shelf", () => {
  for (const packaging of packages) {
    for (const title of [
      release.title,
      "Desire, I Want to Turn Into You",
      "Y".repeat(300),
    ]) {
      const details = spineDetails({ ...release, packaging, title });
      const model = printed(details);
      const shelf = printed(details, true);
      for (const { runs } of [model, shelf]) {
        assert.ok(runs.every((run) => Number.isFinite(run.y)));
        const [artist, dash, album] = runs.slice(-3);
        assert.equal(artist.y, album.y);
        assert.equal(artist.text, details.artist);
        assert.equal(album.text, title);
        assert.equal(dash.text, "–");
        assert.equal(dash.y, artist.y);
        assert.ok(artist.x + artist.maxWidth < dash.x);
        assert.ok(dash.x + dash.maxWidth < album.x);
        assert.ok(album.x - artist.x - artist.maxWidth < 65);
        assert.equal(runs[0].text, details.catalogNumber);
        assert.ok(album.x + album.maxWidth <= runs[0].x - 95);
      }
      const layout = ({ y, ...rest }) => rest;
      assert.deepEqual(model.runs.map(layout), shelf.runs.map(layout));
    }
  }
});

test("an artist keeps the same print style across different releases", () => {
  const details = spineDetails(release);
  const fonts = (title) =>
    printed({ ...details, title })
      .runs.slice(-3)
      .map((run) => run.font);
  assert.deepEqual(fonts("Imaginal Disk"), fonts("Mercurial World"));
  assert.match(fonts("Imaginal Disk")[0], /70px "Roboto Condensed"/);
});

test("all six styles start at the left margin and keep the number at the right", () => {
  for (const artist of ["aB", "bB", "cB", "dB", "eB", "fB"]) {
    for (const shelf of [true, false]) {
      const { runs } = printed({ ...spineDetails(release), artist }, shelf);
      const [name, , title] = runs.slice(-3);
      const [number, label] = runs.slice(0, -3);
      assert.equal(name.text, artist);
      assert.equal(title.text, release.title);
      assert.equal(name.x, 72);
      assert.equal(number.text, "00127");
      assert.equal(number.x + number.maxWidth, 2048 - name.x);
      assert.ok(title.x + title.maxWidth + 96 <= (label ?? number).x);
      if (label) {
        assert.equal(label.text, "Mom+Pop");
        assert.ok(label.x + label.maxWidth < number.x);
      }
    }
  }
});

test("names shrink to keep the full catalog number while the label is optional", () => {
  const details = spineDetails(release);
  const normal = printed({ ...details, artist: "Air", title: "Moon Safari" });
  assert.equal(normal.fit, 1);
  assert.equal(normal.runs[0].text, "00127");
  assert.match(normal.runs[0].font, /46px "Roboto Condensed"/);
  for (const run of normal.runs.slice(-3))
    assert.match(run.font, /(?:70|72)px/);
  const noNumber = printed({ ...details, catalogNumber: "" });
  assert.equal(noNumber.runs[0].text, "Mom+Pop");
  const title = "i MiSS you — Live at the Studio";
  const tighter = printed({ ...details, title, catalogNumber: "abc-00127-CD" });
  assert.equal(tighter.runs[0].text, "abc-00127-CD");
  assert.equal(tighter.runs.at(-1).text, title);
  assert.ok(parseInt(tighter.runs.at(-1).font.match(/(\d+)px/)[1], 10) < 70);
  const long = printed({
    ...details,
    artist: "X".repeat(300),
    title: "Y".repeat(300),
    catalogNumber: "Cd-000127".repeat(10),
  });
  assert.equal(long.runs.length, 4);
  assert.ok(long.fit < 1);
  assert.equal(long.runs[0].text, "Cd-000127".repeat(10));
  assert.equal(long.runs[1].text, "X".repeat(300));
  assert.ok(long.runs.at(-1).x + long.runs.at(-1).maxWidth < long.runs[0].x);
});
