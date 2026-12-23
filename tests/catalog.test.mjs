import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { albumInput, parseTracks } from "../src/catalog/album.ts";
import { slots } from "../src/catalog/packaging.ts";
import { albums, photos } from "../src/db/schema.ts";

test("parses track lines and keeps titles and duplicates in order", () => {
  assert.deepEqual(parseTracks(" Intro 1:03\r\n\nIntro\n1999"), [
    { title: "Intro", duration: "1:03" },
    { title: "Intro", duration: "" },
    { title: "1999", duration: "" },
  ]);
  const tracks = albumInput.shape.discs.element.shape.tracks;
  assert.equal(tracks.safeParse(parseTracks("Track 3:61")).success, false);
});

test("chooses artwork slots by physical packaging and number of discs", () => {
  const roles = slots("Digipak", 2);
  assert.ok(roles.includes("Inside left") && roles.includes("Disc 2"));
  assert.ok(!roles.includes("Tray"));
  assert.ok(slots("Jewel case", 1).includes("Tray"));
});

test("migration supports duplicate copies, draft defaults and photo bytes", async (t) => {
  const client = new PGlite();
  t.after(() => client.close());
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: "drizzle" });
  const album = {
    artist: "Artist",
    title: "Album",
    personal: { notes: "private" },
    details: { discs: [{ format: "CD", tracks: [] }] },
  };
  const [first, other] = await db
    .insert(albums)
    .values([album, album])
    .returning();
  assert.notEqual(first.id, other.id);
  assert.equal(first.published, false);
  const image = new Uint8Array([1, 0, 248, 3]);
  const [saved] = await db
    .insert(photos)
    .values({ albumId: first.id, role: "Front", position: 1, image })
    .returning();
  assert.deepEqual([...saved.image], [...image]);
});
