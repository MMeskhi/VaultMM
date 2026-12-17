import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import sharp from "sharp";
import { prepareZXingModule } from "zxing-wasm/reader";
import {
  prepareZXingModule as prepareWriter,
  writeBarcode,
} from "zxing-wasm/writer";
import { canonicalBarcode } from "../src/catalog/barcode.mjs";
import { decode } from "../src/catalog/decode.mjs";

function localWasm(part) {
  const url = import.meta.resolve(`zxing-wasm/${part}/zxing_${part}.wasm`);
  return { overrides: { wasmBinary: readFileSync(new URL(url)) } };
}
prepareZXingModule(localWasm("reader"));
prepareWriter(localWasm("writer"));

test("UPC-A and EAN-13 check digits, separators and leading zeros", () => {
  assert.equal(canonicalBarcode("5 099930 990326"), "5099930990326");
  assert.equal(canonicalBarcode("0-810090095356"), "810090095356");
  assert.equal(canonicalBarcode("0036000291452"), "036000291452");
  for (const input of [
    "",
    "12345678",
    "81009009535x",
    "810090095357",
    "5400863188000",
    "005400863188009",
  ]) {
    assert.equal(canonicalBarcode(input), null);
  }
});

async function pixels(image) {
  const { data, info } = await image
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    width: info.width,
    height: info.height,
    data: new Uint8ClampedArray(data),
  };
}

for (const [format, code] of [
  ["EAN13", "5400863188009"],
  ["UPCA", "810090095356"],
]) {
  test(`${format} reads at four rotations and under mild blur and tilt`, async () => {
    const { image } = await writeBarcode(code, { format, scale: 3 });
    const symbol = Buffer.from(await image.arrayBuffer());
    for (const angle of [0, 90, 180, 270, 5]) {
      const input = sharp(symbol).rotate(angle, { background: "white" });
      if (angle === 5) input.blur(0.8);
      assert.deepEqual(
        await decode(await pixels(input)),
        [code],
        `${angle} degrees`,
      );
    }
    const small = await sharp(symbol).resize(226).png().toBuffer();
    const cover = sharp({
      create: { width: 1200, height: 1000, channels: 3, background: "#5878ae" },
    }).composite([{ input: small, gravity: "southeast" }]);
    assert.deepEqual(await decode(await pixels(cover)), [code]);
  });
}

test("an image without a barcode returns no candidates", async () => {
  const blank = sharp({
    create: { width: 600, height: 500, channels: 3, background: "white" },
  });
  assert.deepEqual(await decode(await pixels(blank)), []);
});
