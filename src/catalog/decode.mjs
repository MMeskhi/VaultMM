import { readBarcodes } from "zxing-wasm/reader";
import { canonicalBarcode } from "./barcode.mjs";

export async function decode(pixels) {
  const results = await readBarcodes(pixels, {
    formats: ["EAN13", "UPCA"],
    tryRotate: true,
    tryHarder: true,
    minLineCount: 2,
  });
  const codes = new Set();
  for (const result of results) {
    const code = canonicalBarcode(result.text);
    if (code) codes.add(code);
  }
  return [...codes];
}
