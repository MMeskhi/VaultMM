import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { drizzle as remote } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { z } from "zod";
import { albums, photos } from "./schema";

async function connect(): Promise<PgDatabase<PgQueryResultHKT>> {
  if (process.env.DATABASE_URL) {
    const sql = postgres(process.env.DATABASE_URL, {
      prepare: false,
      max: 2,
      ssl: "require",
      idle_timeout: 20,
    });
    return remote(sql);
  }
  if (process.env.VERCEL || process.env.BETTER_AUTH_URL)
    throw new Error("Configure DATABASE_URL for hosted storage.");
  const client = new PGlite(path.resolve("vault-data"));
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: path.resolve("drizzle") });
  return db;
}

// PGlite needs one writer per data directory, including during hot reload.
const runtime = globalThis as typeof globalThis & {
  vaultDb?: ReturnType<typeof connect>;
};
export function database() {
  runtime.vaultDb ??= connect();
  return runtime.vaultDb;
}

export async function listAlbums(includeDrafts = false) {
  const db = await database();
  return db
    .select({
      id: albums.id,
      artist: albums.artist,
      title: albums.title,
      published: albums.published,
      cover: photos.id,
    })
    .from(albums)
    .leftJoin(
      photos,
      and(eq(photos.albumId, albums.id), eq(photos.role, "Front")),
    )
    .where(includeDrafts ? undefined : eq(albums.published, true))
    .orderBy(asc(albums.artist), asc(albums.title));
}

export async function getAlbum(id: string, includeDrafts = false) {
  if (!z.uuid().safeParse(id).success) return;
  const db = await database();
  const [row] = await db
    .select()
    .from(albums)
    .where(
      and(
        eq(albums.id, id),
        includeDrafts ? undefined : eq(albums.published, true),
      ),
    );
  if (!row) return;
  const artwork = await db
    .select({ id: photos.id, role: photos.role })
    .from(photos)
    .where(eq(photos.albumId, id))
    .orderBy(photos.position);
  const { personal, details, ...base } = row;
  // Older copies may still have a saved spine or pocket flap. Preserve those records while
  // keeping the generated print separate from the list of photographs.
  return {
    ...base,
    ...details,
    ...(includeDrafts ? personal : {}),
    artwork: artwork.filter((p) => p.role !== "Spine" && p.role !== "Pocket"),
  };
}
export type Entry = NonNullable<Awaited<ReturnType<typeof getAlbum>>>;

// Only called after the admin owner check. Include drafts without serializing
// every tracklist, private note or photo into the editor.
export async function ownedCopies() {
  const db = await database();
  return db
    .select({
      id: albums.id,
      artist: albums.artist,
      title: albums.title,
      published: albums.published,
      updated: albums.updated,
      barcode: sql<string | null>`${albums.details}->>'barcode'`,
      catalogNumber: sql<string | null>`${albums.details}->>'catalogNumber'`,
      country: sql<string | null>`${albums.details}->>'country'`,
      editionYear: sql<string | null>`${albums.details}->>'editionYear'`,
      releaseId: sql<string | null>`${albums.details}->>'releaseId'`,
    })
    .from(albums)
    .orderBy(
      asc(albums.artist),
      asc(albums.title),
      desc(albums.updated),
      asc(albums.id),
    );
}
export type OwnedCopy = Awaited<ReturnType<typeof ownedCopies>>[number];
