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

test("ratings use half steps from one to five and favorites belong to individual tracks", () => {
  const { rating, discs } = albumInput.shape;
  for (const n of ["", "1", "1.5", "2", "2.5", "3", "3.5", "4", "4.5", "5"])
    assert.equal(rating.parse(n), n);
  for (const n of ["0.5", "3.1", "5.5", "6"])
    assert.equal(rating.safeParse(n).success, false);
  const tracks = [
    { title: "Intro", duration: "" },
    { title: "Intro", duration: "", favorite: true },
  ];
  assert.deepEqual(discs.element.shape.tracks.parse(tracks), tracks);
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
