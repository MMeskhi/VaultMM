import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { AlbumInput } from "../catalog/album";
import { layoutPlan, slots } from "../catalog/packaging";
import { statistics } from "../catalog/statistics";
import { database } from "./connection";
import { albums, photos } from "./schema";

const publicFields = {
  id: albums.id,
  artist: albums.artist,
  title: albums.title,
  cover: photos.id,
  rating: sql<string>`coalesce(${albums.details}->>'rating','')`,
  year: sql<string>`coalesce(${albums.details}->>'year','')`,
  releaseYear: sql<string>`coalesce(nullif(${albums.details}->>'editionYear',''), ${albums.details}->>'year', '')`,
  genres: sql<string>`coalesce(${albums.details}->>'genres','')`,
};
const discCount = sql<number>`jsonb_array_length(${albums.details}->'discs')`;
const frontCover = and(eq(photos.albumId, albums.id), eq(photos.role, "Front"));

// Keep tracklists and private fields (including exact creation times) server-side.
// The returned array is already in most-recently-added order.
export async function listAlbums() {
  const db = await database();
  const back = alias(photos, "back");
  const disc = alias(photos, "disc");
  const sleeve = alias(photos, "sleeve");
  return db
    .select({
      ...publicFields,
      count: discCount,
      back: back.id,
      firstDisc: disc.id,
      sleeve: sleeve.id,
      label: sql<string>`${albums.details}->>'label'`,
      catalogNumber: sql<string>`${albums.details}->>'catalogNumber'`,
      packaging: sql<AlbumInput["packaging"]>`${albums.details}->>'packaging'`,
      layout: sql<AlbumInput["layout"] | null>`${albums.details}->'layout'`,
      format: sql<string>`case when ${albums.details}->'discs' @> '[{"format":"CD"}]' then 'CD' else 'CD-R' end`,
    })
    .from(albums)
    .leftJoin(photos, frontCover)
    .leftJoin(back, and(eq(back.albumId, albums.id), eq(back.role, "Back")))
    .leftJoin(
      sleeve,
      and(eq(sleeve.albumId, albums.id), eq(sleeve.role, "Slipcase front")),
    )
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

export async function collectionStatistics() {
  const db = await database();
  const rows = await db
    .select({
      ...publicFields,
      price: sql<string>`coalesce(${albums.personal}->>'price','')`,
      acquired: sql<string>`coalesce(${albums.personal}->>'acquired','')`,
    })
    .from(albums)
    .leftJoin(photos, frontCover)
    .where(eq(albums.published, true))
    .orderBy(asc(albums.artist), asc(albums.title), asc(albums.id));
  return statistics(rows);
}

export async function publishedDiscCount() {
  const db = await database();
  const [row] = await db
    .select({
      discs: sql<number>`coalesce(sum(${discCount}), 0)::int`,
    })
    .from(albums)
    .where(eq(albums.published, true));
  return row.discs;
}

export async function getAlbum(id: string, includeDrafts = false) {
  if (!z.uuid().safeParse(id).success) return;
  const db = await database();
  const [row] = await db
    .select({
      id: albums.id,
      artist: albums.artist,
      title: albums.title,
      published: albums.published,
      updated: albums.updated,
      details: albums.details,
      ...(includeDrafts ? { personal: albums.personal } : {}),
      // Fetch the ordered manifest in the same snapshot as the release.
      // Legacy spine and pocket files stay in storage for backups.
      artwork: sql<{ id: string; role: string }[]>`(
        select coalesce(jsonb_agg(jsonb_build_object('id', ${photos.id}, 'role', ${photos.role})
          order by ${photos.position}), '[]'::jsonb)
        from ${photos}
        where ${photos.albumId} = ${id} and ${photos.role} not in ('Spine', 'Pocket')
      )`,
    })
    .from(albums)
    .where(
      and(
        eq(albums.id, id),
        includeDrafts ? undefined : eq(albums.published, true),
      ),
    );
  if (!row) return;
  const { personal, details, ...base } = row;
  return { ...base, ...details, ...personal };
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
  // Collapse booklet pages and other repeated roles before the join.
  const artwork = db
    .select({
      album: photos.albumId,
      cover: sql<
        string | null
      >`max(${photos.id}::text) filter (where ${photos.role} = 'Front')`.as(
        "cover",
      ),
      roles: sql<string[]>`jsonb_agg(distinct ${photos.role})`.as("roles"),
    })
    .from(photos)
    .where(isNotNull(photos.albumId))
    .groupBy(photos.albumId)
    .as("artwork");
  const rows = await db
    .select({
      ...identity,
      cover: artwork.cover,
      roles: artwork.roles,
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
    .leftJoin(artwork, eq(artwork.album, albums.id))
    .orderBy(
      asc(albums.artist),
      asc(albums.title),
      desc(albums.updated),
      asc(albums.id),
    );
  return rows.map(({ counts, roles, cover, ...row }) => {
    const views = new Set(roles);
    const expected = slots(row.packaging, counts.length, row.layout);
    const reverse =
      views.has("Booklet") &&
      layoutPlan(row.packaging, counts.length, row.layout).jewelInsert;
    return {
      ...row,
      cover: cover ?? undefined,
      total: expected.length,
      missing: expected.filter(
        (role) => !views.has(role) && !(reverse && role === "Inside cover"),
      ),
      tracks: counts.reduce((n, c) => n + c, 0),
      missingTracks: counts.includes(0),
    };
  });
}
export type DashboardCopy = Awaited<ReturnType<typeof dashboardCopies>>[number];
