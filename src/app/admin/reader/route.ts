import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isOwner } from "../access";

export async function GET() {
  if (!(await isOwner())) return new Response(null, { status: 403 });
  const binary = await readFile(
    join(
      process.cwd(),
      "node_modules/zxing-wasm/dist/reader/zxing_reader.wasm",
    ),
  );
  return new Response(new Uint8Array(binary), {
    headers: {
      "Content-Type": "application/wasm",
      "Cache-Control": "private, max-age=86400",
    },
  });
}
