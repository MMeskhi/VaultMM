import { prepareZXingModule } from "zxing-wasm/reader";
import wasmBinary from "zxing-wasm/reader/zxing_reader.wasm";
import { decode } from "../../src/catalog/decode.mjs";

prepareZXingModule({ overrides: { wasmBinary } });
self.onmessage = async ({ data }) => {
  try {
    self.postMessage(await decode(data));
  } catch {
    self.postMessage(null);
  }
};
