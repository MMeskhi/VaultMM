import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import {
  alias,
  type PgDatabase,
  type PgQueryResultHKT,
} from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { drizzle as remote } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { z } from "zod";
import { type AlbumInput, layoutPlan, slots } from "../catalog/album";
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

// Keep tracklists and private fields (including exact creation times) server-side.
// The returned array is already in most-recently-added order.
export async function listAlbums() {
  const db = await database();
  const back = alias(photos, "back");
  const disc = alias(photos, "disc");
  return db
    .select({
      id: albums.id,
      artist: albums.artist,
      title: albums.title,
      cover: photos.id,
      back: back.id,
      firstDisc: disc.id,
      year: sql<string>`${albums.details}->>'year'`,
      releaseYear: sql<string>`coalesce(nullif(${albums.details}->>'editionYear',''), ${albums.details}->>'year')`,
      label: sql<string>`${albums.details}->>'label'`,
      catalogNumber: sql<string>`${albums.details}->>'catalogNumber'`,
      packaging: sql<AlbumInput["packaging"]>`${albums.details}->>'packaging'`,
      layout: sql<AlbumInput["layout"] | null>`${albums.details}->'layout'`,
      count: sql<number>`jsonb_array_length(${albums.details}->'discs')`,
      format: sql<string>`case when ${albums.details}->'discs' @> '[{"format":"CD"}]' then 'CD' else 'CD-R' end`,
    })
    .from(albums)
    .leftJoin(
      photos,
      and(eq(photos.albumId, albums.id), eq(photos.role, "Front")),
    )
    .leftJoin(back, and(eq(back.albumId, albums.id), eq(back.role, "Back")))
    .leftJoin(disc, and(eq(disc.albumId, albums.id), eq(disc.role, "Disc 1")))
    .where(eq(albums.published, true))
    .orderBy(
      sql`${albums.personal}->>'addedAt' desc nulls last`,
      asc(albums.artist),
      asc(albums.title),
      asc(albums.id),
    );
}
export type PublicAlbum = Awaited<ReturnType<typeof listAlbums>>[number];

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
const identity = {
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
};
export async function ownedCopies() {
  const db = await database();
  return db
    .select(identity)
    .from(albums)
    .orderBy(
      asc(albums.artist),
      asc(albums.title),
      desc(albums.updated),
      asc(albums.id),
    );
}
export type OwnedCopy = Awaited<ReturnType<typeof ownedCopies>>[number];

// Owner dashboard only. Keep tracks, artwork bytes and private notes off the wire.
export async function dashboardCopies() {
  const db = await database();
  const rows = await db
    .select({
      ...identity,
      addedAt: sql<string | null>`${albums.personal}->>'addedAt'`,
      year: sql<string>`${albums.details}->>'year'`,
      label: sql<string>`${albums.details}->>'label'`,
      genres: sql<string>`${albums.details}->>'genres'`,
      layout: sql<AlbumInput["layout"]>`${albums.details}->'layout'`,
      packaging: sql<AlbumInput["packaging"]>`${albums.details}->>'packaging'`,
      counts: sql<
        number[]
      >`(select jsonb_agg(jsonb_array_length(disc->'tracks')) from jsonb_array_elements(${albums.details}->'discs') disc)`,
    })
    .from(albums)
    .orderBy(
      asc(albums.artist),
      asc(albums.title),
      desc(albums.updated),
      asc(albums.id),
    );
  const images = await db
    .select({ album: photos.albumId, id: photos.id, role: photos.role })
    .from(photos)
    .where(isNotNull(photos.albumId));
  const byAlbum = new Map<string, Map<string, string>>();
  for (const image of images) {
    if (!image.album) continue;
    const views = byAlbum.get(image.album) ?? new Map<string, string>();
    views.set(image.role, image.id);
    byAlbum.set(image.album, views);
  }
  return rows.map(({ counts, ...row }) => {
    const views = byAlbum.get(row.id);
    const expected = slots(row.packaging, counts.length, row.layout);
    const reverse =
      views?.has("Booklet") &&
      layoutPlan(row.packaging, counts.length, row.layout).jewelInsert;
    return {
      ...row,
      cover: views?.get("Front"),
      total: expected.length,
      missing: expected.filter(
        (role) => !views?.has(role) && !(reverse && role === "Inside cover"),
      ),
      tracks: counts.reduce((n, c) => n + c, 0),
      missingTracks: counts.includes(0),
    };
  });
}
export type DashboardCopy = Awaited<ReturnType<typeof dashboardCopies>>[number];
