import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { albums, photos } from "../src/db/schema.ts";

const hooks = registerHooks({
  resolve(name, context, next) {
    return next(name === "./schema" ? "./schema.ts" : name, context);
  },
});
const { deleteAlbums, cleanDeletedPhotos, pendingCleanup } = await import(
  "../src/db/delete-albums.ts"
);
hooks.deregister();

test("deleting specific copies and reclaiming storage", async (t) => {
  const client = new PGlite();
  t.after(() => client.close());
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: "drizzle" });
  const album = {
    artist: "Same artist",
    title: "Same title",
    details: {},
    personal: {},
  };
  const [draft, live, other] = await db
    .insert(albums)
    .values([album, { ...album, published: true }, album])
    .returning();
  const selection = [draft, live].map(({ id, updated }) => ({
    id,
    updated: updated.toISOString(),
  }));
  const local = {
    position: 0,
    role: "Front",
    image: new Uint8Array([1, 2, 3]),
  };
  const remote = { position: 1, role: "Booklet" };
  await db.insert(photos).values([
    { ...local, albumId: draft.id },
    { ...local, albumId: live.id, role: "Spine" },
    { ...remote, albumId: live.id, objectKey: "photos/1.webp" },
    { ...remote, albumId: live.id, objectKey: "photos/2.webp", role: "Pocket" },
    { ...remote, albumId: other.id, objectKey: "photos/3.webp" },
    { ...remote, role: "pending", objectKey: "photos/4.webp" },
  ]);

  await t.test(
    "a stale, missing or repeated copy leaves the entire selection intact",
    async () => {
      for (const invalid of [
        { ...selection[1], updated: new Date(0).toISOString() },
        { ...selection[1], id: crypto.randomUUID() },
        selection[0],
      ]) {
        assert.equal(await deleteAlbums(db, [selection[0], invalid]), false);
      }
      assert.equal(await db.$count(albums), 3);
      assert.equal(await db.$count(photos), 6);
      assert.equal(await pendingCleanup(db), 0);
    },
  );

  await t.test(
    "draft and published copies cascade local bytes and detach only their remote keys",
    async () => {
      assert.equal(await deleteAlbums(db, selection), true);
      assert.deepEqual(await db.select({ id: albums.id }).from(albums), [
        { id: other.id },
      ]);
      assert.equal(await db.$count(photos), 4);
      assert.equal(await pendingCleanup(db), 2);
      assert.equal(await db.$count(photos, eq(photos.albumId, other.id)), 1);
      assert.equal(await deleteAlbums(db, selection), false);
    },
  );

  await t.test(
    "failed removal retries only the remaining key and preserves pending uploads",
    async () => {
      const calls = [];
      const first = await cleanDeletedPhotos(db, async (key) => {
        calls.push(key);
        if (key === "photos/1.webp") throw new Error("offline");
      });
      assert.deepEqual(first, { remaining: 1, failed: true });
      assert.deepEqual(calls.sort(), ["photos/1.webp", "photos/2.webp"]);
      calls.length = 0;
      const retry = await cleanDeletedPhotos(db, async (key) => {
        calls.push(key);
      });
      assert.deepEqual(retry, { remaining: 0, failed: false });
      assert.deepEqual(calls, ["photos/1.webp"]);
      assert.equal(await db.$count(photos), 2);
      assert.equal(await db.$count(photos, eq(photos.role, "pending")), 1);
    },
  );
});
