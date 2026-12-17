import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { BlockList } from "node:net";
import { networkInterfaces } from "node:os";
import { prepareZXingModule, writeBarcode } from "zxing-wasm/writer";
import { createMusicBrainz } from "../../src/catalog/musicbrainz.mjs";
import { labHandler } from "./serve.mjs";
import "./build.mjs";

const lan = new BlockList();
lan.addSubnet("10.0.0.0", 8);
lan.addSubnet("172.16.0.0", 12);
lan.addSubnet("192.168.0.0", 16);
const addresses = Object.values(networkInterfaces())
  .flat()
  .filter(
    (ip) => ip?.family === "IPv4" && !ip.internal && lan.check(ip.address),
  );
const selected =
  addresses.find((ip) => ip.address === process.argv[2]) ??
  (!process.argv[2] && addresses.length === 1 && addresses[0]);
if (!selected) {
  if (!addresses.length) throw Error("Connect to your home network first.");
  console.log("Choose the address on the same network as your phone.");
  for (const ip of addresses)
    console.log(`corepack.cmd pnpm barcode:phone ${ip.address}`);
  process.exit(1);
}

const host = selected.address;
const port = 4178;
const path = `/${randomBytes(8).toString("hex")}`;
const url = `http://${host}:${port}${path}`;
const local = new BlockList();
local.addSubnet(host, Number(selected.cidr.split("/")[1]));
const html = readFileSync("build/VaultMM-barcode.html");
prepareZXingModule({
  overrides: {
    wasmBinary: readFileSync(
      new URL(import.meta.resolve("zxing-wasm/writer/zxing_writer.wasm")),
    ),
  },
});
const qr = await writeBarcode(url, { format: "QRCode", addQuietZones: true });

const server = createServer(
  labHandler({
    local,
    authority: `${host}:${port}`,
    path,
    html,
    lookup: createMusicBrainz(),
  }),
);
server.on("error", (error) => {
  console.error(
    error.code === "EADDRINUSE"
      ? "Port 4178 is busy. Close the previous scanner first."
      : error.message,
  );
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log(
    "\nOn the same home network, scan with Camera or open in Safari:",
  );
  if (qr.utf8) {
    for (const line of qr.utf8.split("\n")) {
      if (line) console.log(`\x1b[30;107m${line}\x1b[0m`);
    }
  }
  console.log(`\n${url}\n\nPress Ctrl+C to stop sharing the scanner.\n`);
});
