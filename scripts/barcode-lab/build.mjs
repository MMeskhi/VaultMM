import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "esbuild";

// One portable file, including the worker and WASM. No CDN or app server.
async function bundle(entry) {
  const result = await build({
    entryPoints: [`scripts/barcode-lab/${entry}.mjs`],
    bundle: true,
    write: false,
    loader: { ".wasm": "binary" },
    minify: true,
  });
  return result.outputFiles[0].text;
}

const html = await readFile(new URL("./index.html", import.meta.url), "utf8");
const worker = await bundle("worker");
const app = await bundle("app");
const license = await readFile("node_modules/zxing-wasm/LICENSE", "utf8");
await mkdir("build", { recursive: true });
const output = resolve("build/VaultMM-barcode.html");
await writeFile(
  output,
  html
    .replace("<!-- license -->", () => `<!-- zxing-wasm\n${license} -->`)
    .replace("/* worker */", () => worker)
    .replace("/* app */", () => app),
);
console.log(`Open ${output} in your browser.`);
