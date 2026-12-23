import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { albums, photos } from "../src/db/schema.ts";

const hooks = registerHooks({
  resolve(name, context, next) {
    return next(
      ["./schema", "./connection", "../catalog/packaging"].includes(name)
        ? `${name}.ts`
        : name,
      context,
    );
  },
});
const { getAlbum, dashboardCopies, listAlbums } = await import(
  "../src/db/catalog.ts"
);
hooks.deregister();

test("catalog reads isolate private data and preserve ordered artwork in one query", async (t) => {
  const client = new PGlite();
  const queries = [];
  const db = drizzle(client, {
    logger: {
      logQuery(query) {
        queries.push(query);
      },
    },
  });
  globalThis.vaultDb = Promise.resolve(db);
  t.after(async () => {
    delete globalThis.vaultDb;
    await client.close();
  });
  await migrate(db, { migrationsFolder: "drizzle" });
  const input = {
    artist: "Example",
    title: "Live",
    details: {
      packaging: "Jewel case",
      discs: [{ format: "CD", tracks: [{ title: "One" }] }],
    },
    personal: { notes: "private note" },
  };
  const [live, draft] = await db
    .insert(albums)
    .values([{ ...input, published: true }, input])
    .returning();
  const rows = await db
    .insert(photos)
    .values(
      ["Booklet", "Front", "Booklet", "Spine", "Pocket", "Back"].map(
        (role, i) => ({
          role,
          albumId: live.id,
          position: [3, 0, 2, 4, 5, 1][i],
          image: new Uint8Array([i]),
        }),
      ),
    )
    .returning();
  assert.equal(await getAlbum(draft.id), undefined);
  assert.equal((await getAlbum(draft.id, true)).notes, "private note");
  assert.deepEqual(
    (await listAlbums()).map((a) => a.id),
    [live.id],
  );
  queries.length = 0;
  const copy = await getAlbum(live.id);
  assert.equal(queries.length, 1);
  assert.doesNotMatch(queries[0], /personal|object_key|"image"/);
  assert.ok(!("notes" in copy));
  assert.deepEqual(
    copy.artwork,
    [1, 5, 2, 0].map((i) => ({ id: rows[i].id, role: rows[i].role })),
  );
  queries.length = 0;
  const items = await dashboardCopies();
  assert.equal(queries.length, 1);
  assert.equal(items.length, 2);
  const published = items.find((a) => a.published);
  assert.equal(published.cover, rows[1].id);
  assert.equal(published.tracks, 1);
  assert.deepEqual(published.missing, ["Tray", "Disc 1"]);
  const empty = items.find((a) => !a.published);
  assert.equal(empty.cover, undefined);
  assert.equal(empty.missing.length, empty.total);
});
