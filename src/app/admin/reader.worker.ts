import { prepareZXingModule } from "zxing-wasm/reader";
import { decode } from "@/catalog/decode.mjs";

let ready = false;
self.onmessage = async ({ data }: MessageEvent<ImageData>) => {
  try {
    if (!ready) {
      const response = await fetch("/admin/reader");
      if (!response.ok) throw new Error();
      prepareZXingModule({
        overrides: { wasmBinary: await response.arrayBuffer() },
      });
      ready = true;
    }
    self.postMessage(await decode(data));
  } catch {
    self.postMessage(null);
  }
};
