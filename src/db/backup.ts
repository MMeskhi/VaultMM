import { createHash } from "node:crypto";
import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { strToU8, Zip, ZipPassThrough } from "fflate";
import { type Catalog, catalog, csv } from "../catalog/backup";
import type { database } from "./catalog";
import { albums, photos } from "./schema";

type DB = Awaited<ReturnType<typeof database>>;
export async function snapshot(db: DB) {
  return db.transaction(
    async (tx) => {
      const rows = await tx
        .select()
        .from(albums)
        .orderBy(albums.artist, albums.title, albums.id);
      const { id, albumId, role, position, created } = photos;
      const images = await tx
        .select({ id, albumId, role, position, created })
        .from(photos)
        .where(isNotNull(albumId))
        .orderBy(albumId, position, id);
      return catalog.parse({
        format: "VaultMM/1",
        exported: new Date().toISOString(),
        albums: rows.map((a) => ({ ...a, updated: a.updated.toISOString() })),
        photos: images.map((p) => ({ ...p, created: p.created.toISOString() })),
      });
    },
    { isolationLevel: "repeatable read" },
  );
}

export function digest(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

// Store WebP files as-is and release each buffer before fetching the next.
export async function* archive(
  db: DB,
  data: Catalog,
  read: (key: string) => Promise<Uint8Array>,
) {
  const parts: Uint8Array[] = [];
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    parts.push(chunk);
  });
  const hashes: Record<string, string> = {};
  function add(name: string, bytes: Uint8Array) {
    hashes[name] = digest(bytes);
    const entry = new ZipPassThrough(name);
    zip.add(entry);
    entry.push(bytes, true);
    return parts.splice(0);
  }
  yield* add("catalog.json", strToU8(JSON.stringify(data)));
  yield* add("albums.csv", strToU8(csv(data)));
  for (const p of data.photos) {
    const [stored] = await db
      .select({ key: photos.objectKey, image: photos.image })
      .from(photos)
      .where(and(eq(photos.id, p.id), eq(photos.albumId, p.albumId)));
    const bytes = stored?.key ? await read(stored.key) : stored?.image;
    if (!bytes?.length) throw new Error("Missing photo. Start a new backup.");
    yield* add(`photos/${p.id}.webp`, bytes);
  }
  yield* add("checksums.json", strToU8(JSON.stringify(hashes)));
  zip.end();
  yield* parts;
}

export type Staged = { id: string; hash: string };
export async function restore(db: DB, data: Catalog, staged: Staged[]) {
  if (!data.albums.length || staged.length !== data.photos.length)
    throw new Error("Incomplete backup");
  return db.transaction(async (tx) => {
    // Serialize the empty check with concurrent inserts, including normal saves.
    await tx.execute(sql`lock table albums in share row exclusive mode`);
    if (await tx.$count(albums)) return false;
    for (let i = 0; i < data.albums.length; i += 100) {
      await tx
        .insert(albums)
        .values(
          data.albums
            .slice(i, i + 100)
            .map((a) => ({ ...a, updated: new Date(a.updated) })),
        );
    }
    for (let i = 0; i < staged.length; i += 100) {
      const batch = staged.slice(i, i + 100);
      const rows = await tx
        .delete(photos)
        .where(
          and(
            isNull(photos.albumId),
            inArray(
              photos.id,
              batch.map((b) => b.id),
            ),
          ),
        )
        .returning({
          id: photos.id,
          role: photos.role,
          objectKey: photos.objectKey,
          image: photos.image,
        });
      const byId = new Map(rows.map((r) => [r.id, r]));
      if (rows.length !== batch.length) throw new Error("Missing upload");
      await tx.insert(photos).values(
        batch.map(({ id, hash }, j) => {
          const row = byId.get(id);
          if (!row || row.role !== `restore:${hash}`)
            throw new Error("Invalid upload");
          const p = data.photos[i + j];
          return {
            ...p,
            created: new Date(p.created),
            objectKey: row.objectKey,
            image: row.image,
          };
        }),
      );
    }
    return true;
  });
}
