import { Unzip } from "fflate";
import { catalog } from "./backup";

export async function inspect(file: Blob, progress: (text: string) => void) {
  // VaultMM writes single-disk ZIPs without comments. A streaming decoder
  // alone can emit all the files even if a download lost its directory.
  const end = new DataView(await file.slice(-22).arrayBuffer());
  if (
    end.byteLength !== 22 ||
    end.getUint32(0, true) !== 0x06054b50 ||
    end.getUint32(12, true) + end.getUint32(16, true) + 22 !== file.size
  )
    throw new Error("Incomplete ZIP directory.");
  const entries = new Map<string, Blob>();
  const names = new Set<string>();
  const reader = new Unzip((entry) => {
    if (
      entry.compression !== 0 ||
      names.has(entry.name) ||
      !/^(catalog\.json|albums\.csv|checksums\.json|photos\/[a-f0-9-]{36}\.webp)$/i.test(
        entry.name,
      )
    )
      throw new Error("Unexpected backup entry.");
    names.add(entry.name);
    const parts: Blob[] = [];
    entry.ondata = (error, chunk, done) => {
      if (error) throw error;
      parts.push(new Blob([new Uint8Array(chunk)]));
      if (done) entries.set(entry.name, new Blob(parts));
    };
    entry.start();
  });
  const step = 1024 * 1024;
  for (let i = 0; i < file.size; i += step) {
    const chunk = await file.slice(i, i + step).arrayBuffer();
    reader.push(new Uint8Array(chunk), i + step >= file.size);
    progress(
      `Reading ZIP · ${Math.round((100 * (i + chunk.byteLength)) / file.size)}%`,
    );
  }
  async function json(name: string) {
    const entry = entries.get(name);
    if (!entry || entry.size > 64000000)
      throw new Error("Missing or oversized backup file.");
    return JSON.parse(await entry.text());
  }
  const data = catalog.parse(await json("catalog.json"));
  const hashes: Record<string, string> = await json("checksums.json");
  if (
    !data.albums.length ||
    entries.size !== data.photos.length + 3 ||
    names.size !== entries.size ||
    end.getUint16(10, true) !== entries.size
  )
    throw new Error("Incomplete backup.");
  const files = [
    "catalog.json",
    "albums.csv",
    ...data.photos.map((p) => `photos/${p.id}.webp`),
  ];
  for (const [i, name] of files.entries()) {
    const part = entries.get(name);
    if (!part?.size) throw new Error("Missing file.");
    const hash = await crypto.subtle.digest(
      "SHA-256",
      await part.arrayBuffer(),
    );
    if (
      Array.from(new Uint8Array(hash), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("") !== hashes[name]
    )
      throw new Error("Checksum mismatch.");
    if (i >= 2) progress(`Checking photo ${i - 1} of ${data.photos.length}…`);
  }
  return { data, entries, hashes };
}
